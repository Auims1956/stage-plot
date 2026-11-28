import { cloneSpecs } from './factory'
import { iconCorners } from './geometry'
import { applyFacing, conductorPlacement, labelFootprint, syncLabels } from './model'
import type { InstrumentSpec, Placement, Plot, Stage } from './types'
import { today, uid } from './types'

interface ArcOpts {
  instrumentId: string
  section: string
  count: number
  gap: number
  perStand: number
  radius: number
  centerDeg: number
  cx: number
  cy: number
}

/** Players on an arc around the conductor. `gap` is the chord between neighbors. */
function arc(opts: ArcOpts): Placement[] {
  const out: Placement[] = []
  const step = opts.count <= 1 ? 0 : 2 * Math.asin(Math.min(0.99, opts.gap / (2 * opts.radius)))
  const start = (opts.centerDeg * Math.PI) / 180 - (step * (opts.count - 1)) / 2
  let standId: string | null = null
  let filled = 0
  for (let i = 0; i < opts.count; i++) {
    if (opts.perStand > 1 && filled === 0) standId = opts.count - i >= 2 ? uid() : null
    const t = start + step * i
    out.push({
      id: uid(),
      instrumentId: opts.instrumentId,
      section: opts.section,
      x: opts.cx + Math.sin(t) * opts.radius,
      y: opts.cy + Math.cos(t) * opts.radius,
      rotation: 0,
      faceConductor: true,
      standId: opts.perStand > 1 ? standId : null,
    })
    if (opts.perStand > 1) {
      filled++
      if (filled >= opts.perStand) {
        filled = 0
        standId = null
      }
    }
  }
  return out
}

interface Row {
  instrumentId: string
  section: string
  count: number
  /** Chord between chairs, at the studio default for that instrument. */
  gap: number
  perStand: number
  radius: number
  /** Degrees. 0 is straight upstage, positive is stage right. */
  centerDeg: number
}

const FRONT = new Set(['1st Violin', 'Cello'])
const BACK = new Set([
  '2nd Violin',
  'Viola',
  'Flute',
  'Oboe',
  'Clarinet',
  'Bassoon',
  'Horn',
  'Trumpet',
  'Trombone',
  'Tuba',
  'Timpani',
])

function boundsOf(plot: Plot): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  const take = (x: number, y: number) => {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  for (const p of plot.placements) {
    for (const c of iconCorners(p)) take(c.x, c.y)
  }
  for (const label of plot.labels) {
    const box = labelFootprint(label.text, label.x, label.y, label.align)
    take(box.minX, box.minY)
    take(box.maxX, box.maxY)
  }
  return { minX, maxX, minY, maxY }
}

/** Translate a conductor-at-origin plot so the podium sits on the apron and the stage contains every icon and label. */
function fitStage(plot: Plot): Plot {
  const b = boundsOf(plot)
  const margin = 2.5
  const width = Math.max(36, Math.ceil((b.maxX - b.minX + margin * 2) / 2) * 2)
  const front = 2
  const depth = Math.max(28, Math.ceil((b.maxY - b.minY + front + margin) / 2) * 2)
  const dx = margin - b.minX
  const dy = front - b.minY
  const stage: Stage = {
    width,
    depth,
    units: 'ft',
    shape: 'rectangle',
    frontWidth: width,
    curve: 0,
    grid: 2,
    showGrid: true,
    risers: [],
  }
  const moved: Plot = {
    ...plot,
    stage,
    placements: plot.placements.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
    labels: plot.labels.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy })),
  }
  const frontRow = moved.placements.filter((p) => FRONT.has(p.section))
  const backRow = moved.placements.filter((p) => BACK.has(p.section))
  if (frontRow.length && backRow.length) {
    // Seat positions, not the whole drawing: feet and stands may overhang the riser lip.
    const frontBack = Math.max(...frontRow.map((p) => p.y))
    const backFront = Math.min(...backRow.map((p) => p.y))
    if (backFront > frontBack + 0.6) {
      const edge = Math.round(((frontBack + backFront) / 2) * 2) / 2
      const y = Math.min(Math.max(edge, 8), depth - 8)
      let x1 = 3
      let x2 = width - 3
      for (const p of moved.placements) {
        if (!p.section || FRONT.has(p.section) || BACK.has(p.section)) continue
        const box = iconCorners(p).reduce(
          (acc, c) => ({
            minX: Math.min(acc.minX, c.x),
            maxX: Math.max(acc.maxX, c.x),
            minY: Math.min(acc.minY, c.y),
            maxY: Math.max(acc.maxY, c.y),
          }),
          { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
        )
        if (box.minY < y - 0.4 && box.maxY > y + 0.4) {
          if (box.minX > width / 2) x2 = Math.min(x2, box.minX - 1)
          else x1 = Math.max(x1, box.maxX + 1)
        }
      }
      if (x2 - x1 > 12) {
        moved.stage = {
          ...moved.stage,
          risers: [
            {
              id: uid(),
              name: 'Riser',
              x: x1,
              y,
              w: x2 - x1,
              d: Math.max(6, depth - y - 2),
              heightIn: 8,
            },
          ],
        }
      }
    }
  }
  return moved
}

function plotFrom(name: string, rows: Row[], specs: InstrumentSpec[]): Plot {
  const placements = rows.flatMap((row) =>
    arc({ ...row, cx: 0, cy: 0 }),
  )
  const stage: Stage = {
    width: 40,
    depth: 30,
    units: 'ft',
    shape: 'rectangle',
    frontWidth: 40,
    curve: 0,
    grid: 2,
    showGrid: true,
    risers: [],
  }
  const draft: Plot = {
    id: uid(),
    name,
    updatedAt: new Date().toISOString(),
    stage,
    placements: [conductorPlacement(stage), ...placements],
    labels: [],
    hiddenSections: [],
    title: { project: name, studio: '', date: today(), notes: '' },
    specs: cloneSpecs(specs),
    conductorCentered: true,
  }
  // conductorPlacement uses the temporary stage. Pin the conductor to the origin before fitting.
  draft.placements = draft.placements.map((p) =>
    p.instrumentId === 'conductor-unit' ? { ...p, x: 0, y: 0 } : p,
  )
  return fitStage(syncLabels(applyFacing(draft)))
}

export interface BuiltInTemplate {
  id: string
  name: string
  blurb: string
  build: (specs: InstrumentSpec[]) => Plot
}

const violinGap = 2.75
const violinRow = 4.25
const celloGap = 3.75
const celloRow = 5
const bassGap = 4.25
const bassRow = 5.5

export const BUILTIN_TEMPLATES: BuiltInTemplate[] = [
  {
    id: 'strings-10-8-6-6-4',
    name: 'Standard strings 10-8-6-6-4',
    blurb: '1st and 2nd violins, violas, cellos, and basses on arcs around the conductor.',
    build: (specs) =>
      plotFrom(
        'Standard strings 10-8-6-6-4',
        [
          { instrumentId: 'violin', section: '1st Violin', count: 6, gap: violinGap, perStand: 2, radius: 11, centerDeg: -48 },
          { instrumentId: 'violin', section: '1st Violin', count: 4, gap: violinGap, perStand: 2, radius: 11 + violinRow, centerDeg: -48 },
          { instrumentId: 'cello', section: 'Cello', count: 4, gap: celloGap, perStand: 2, radius: 11.5, centerDeg: 34 },
          { instrumentId: 'cello', section: 'Cello', count: 2, gap: celloGap, perStand: 2, radius: 11.5 + celloRow, centerDeg: 34 },
          { instrumentId: 'string-bass', section: 'Bass', count: 2, gap: bassGap, perStand: 1, radius: 17.5, centerDeg: 70 },
          { instrumentId: 'string-bass', section: 'Bass', count: 2, gap: bassGap, perStand: 1, radius: 17.5 + bassRow, centerDeg: 70 },
          { instrumentId: 'violin', section: '2nd Violin', count: 4, gap: violinGap, perStand: 2, radius: 23, centerDeg: -36 },
          { instrumentId: 'violin', section: '2nd Violin', count: 4, gap: violinGap, perStand: 2, radius: 23 + violinRow, centerDeg: -36 },
          { instrumentId: 'viola', section: 'Viola', count: 4, gap: violinGap, perStand: 2, radius: 23, centerDeg: 6 },
          { instrumentId: 'viola', section: 'Viola', count: 2, gap: violinGap, perStand: 2, radius: 23 + violinRow, centerDeg: 6 },
        ],
        specs,
      ),
  },
  {
    id: 'full-orchestra',
    name: 'Full orchestra',
    blurb: 'Strings, woodwinds, horns, brass, harp, piano, celeste, and timpani on concentric arcs.',
    build: (specs) =>
      plotFrom(
        'Full orchestra',
        [
          { instrumentId: 'violin', section: '1st Violin', count: 6, gap: violinGap, perStand: 2, radius: 11, centerDeg: -48 },
          { instrumentId: 'violin', section: '1st Violin', count: 4, gap: violinGap, perStand: 2, radius: 11 + violinRow, centerDeg: -48 },
          { instrumentId: 'cello', section: 'Cello', count: 4, gap: celloGap, perStand: 2, radius: 11.5, centerDeg: 34 },
          { instrumentId: 'cello', section: 'Cello', count: 2, gap: celloGap, perStand: 2, radius: 11.5 + celloRow, centerDeg: 34 },
          { instrumentId: 'string-bass', section: 'Bass', count: 2, gap: bassGap, perStand: 1, radius: 17.5, centerDeg: 70 },
          { instrumentId: 'string-bass', section: 'Bass', count: 2, gap: bassGap, perStand: 1, radius: 17.5 + bassRow, centerDeg: 70 },
          { instrumentId: 'violin', section: '2nd Violin', count: 4, gap: violinGap, perStand: 2, radius: 23, centerDeg: -34 },
          { instrumentId: 'violin', section: '2nd Violin', count: 4, gap: violinGap, perStand: 2, radius: 23 + violinRow, centerDeg: -34 },
          { instrumentId: 'viola', section: 'Viola', count: 4, gap: violinGap, perStand: 2, radius: 23, centerDeg: 2 },
          { instrumentId: 'viola', section: 'Viola', count: 2, gap: violinGap, perStand: 2, radius: 23 + violinRow, centerDeg: 2 },
          { instrumentId: 'harp', section: 'Harp', count: 1, gap: 5, perStand: 1, radius: 36, centerDeg: 10 },
          { instrumentId: 'flute', section: 'Flute', count: 3, gap: 4, perStand: 1, radius: 31.5, centerDeg: -28 },
          { instrumentId: 'oboe', section: 'Oboe', count: 2, gap: 3.25, perStand: 1, radius: 31.5, centerDeg: -8 },
          { instrumentId: 'clarinet', section: 'Clarinet', count: 3, gap: 3.25, perStand: 1, radius: 36, centerDeg: -28 },
          { instrumentId: 'bassoon', section: 'Bassoon', count: 3, gap: 3.25, perStand: 1, radius: 36, centerDeg: -6 },
          { instrumentId: 'horn', section: 'Horn', count: 5, gap: 4, perStand: 1, radius: 41, centerDeg: -16 },
          { instrumentId: 'trumpet', section: 'Trumpet', count: 3, gap: 3.75, perStand: 1, radius: 28, centerDeg: 26 },
          { instrumentId: 'trombone', section: 'Trombone', count: 3, gap: 3.75, perStand: 1, radius: 34, centerDeg: 24 },
          { instrumentId: 'tuba', section: 'Tuba', count: 1, gap: 4, perStand: 1, radius: 38, centerDeg: 40 },
          { instrumentId: 'piano', section: 'Piano', count: 1, gap: 10, perStand: 1, radius: 32, centerDeg: 54 },
          { instrumentId: 'celeste', section: 'Celeste', count: 1, gap: 5, perStand: 1, radius: 40, centerDeg: 66 },
          { instrumentId: 'timpani', section: 'Timpani', count: 1, gap: 8, perStand: 1, radius: 44, centerDeg: 20 },
        ],
        specs,
      ),
  },
  {
    id: 'chamber',
    name: 'Chamber orchestra',
    blurb: 'Strings 8-6-4-4-2 with double winds and two horns.',
    build: (specs) =>
      plotFrom(
        'Chamber orchestra',
        [
          { instrumentId: 'violin', section: '1st Violin', count: 4, gap: violinGap, perStand: 2, radius: 10.5, centerDeg: -42 },
          { instrumentId: 'violin', section: '1st Violin', count: 4, gap: violinGap, perStand: 2, radius: 10.5 + violinRow, centerDeg: -42 },
          { instrumentId: 'cello', section: 'Cello', count: 4, gap: celloGap, perStand: 2, radius: 11, centerDeg: 32 },
          { instrumentId: 'string-bass', section: 'Bass', count: 2, gap: bassGap, perStand: 1, radius: 16.5, centerDeg: 66 },
          { instrumentId: 'violin', section: '2nd Violin', count: 4, gap: violinGap, perStand: 2, radius: 21, centerDeg: -36 },
          { instrumentId: 'violin', section: '2nd Violin', count: 2, gap: violinGap, perStand: 2, radius: 21 + violinRow, centerDeg: -36 },
          { instrumentId: 'viola', section: 'Viola', count: 4, gap: violinGap, perStand: 2, radius: 21, centerDeg: 8 },
          { instrumentId: 'flute', section: 'Flute', count: 2, gap: 4, perStand: 1, radius: 30.5, centerDeg: -26 },
          { instrumentId: 'oboe', section: 'Oboe', count: 2, gap: 3.25, perStand: 1, radius: 30.5, centerDeg: -6 },
          { instrumentId: 'clarinet', section: 'Clarinet', count: 2, gap: 3.25, perStand: 1, radius: 35, centerDeg: -24 },
          { instrumentId: 'bassoon', section: 'Bassoon', count: 2, gap: 3.25, perStand: 1, radius: 35, centerDeg: -4 },
          { instrumentId: 'horn', section: 'Horn', count: 2, gap: 4, perStand: 1, radius: 39.5, centerDeg: -14 },
        ],
        specs,
      ),
  },
]
