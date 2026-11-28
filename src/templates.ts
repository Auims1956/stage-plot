import { cloneSpecs, FACTORY_SPECS } from './factory'
import { iconCorners } from './geometry'
import { chairWidthFeet, deskPlayer } from './desks'
import { iconBox, iconMeta } from './icons/library'
import { applyFacing, conductorPlacement, labelFootprint, syncLabels } from './model'
import type { InstrumentSpec, Placement, Plot, Stage } from './types'
import { today, uid } from './types'

interface ArcOpts {
  instrumentId: string
  section: string
  count: number
  perStand: number
  radius: number
  centerDeg: number
  cx: number
  cy: number
}

/** Variable chords along an arc. `gaps` has one entry per step between players. */
function arcGaps(opts: ArcOpts & { gaps: number[] }): Placement[] {
  const out: Placement[] = []
  const steps = opts.gaps.map((gap) => 2 * Math.asin(Math.min(0.99, gap / (2 * opts.radius))))
  const total = steps.reduce((s, n) => s + n, 0)
  let cursor = (opts.centerDeg * Math.PI) / 180 - total / 2
  let standId: string | null = null
  let filled = 0
  for (let i = 0; i < opts.count; i++) {
    if (opts.perStand > 1 && filled === 0) standId = opts.count - i >= 2 ? uid() : null
    const t = cursor
    if (i < steps.length) cursor += steps[i]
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
    for (const c of iconCorners(p, plot.specs)) take(c.x, c.y)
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
    grid: 1,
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
        const box = iconCorners(p, moved.specs).reduce(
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

function drawingBox(id: string): { w: number; front: number; back: number } {
  const meta = iconMeta(id)
  const box = meta ? iconBox(meta) : { w: 3.2, h: 4, ax: 1.6, ay: 2.2 }
  return { w: box.w, front: box.h - box.ay, back: box.ay }
}

/** Chord that keeps the drawings from stacking. Stand partners sit a little closer than neighboring pairs. */
function playerGaps(id: string, count: number, perStand: number): number[] {
  const player = deskPlayer(id)
  if (player) {
    // Desk anchors are midpoints. Seats sit (chair + 2) / 2 to either side, so neighboring desks need that plus the drawing.
    const internal = chairWidthFeet(player) + 2
    const drawn = drawingBox(player).w
    const gap = internal + drawn + 1.25
    return Array.from({ length: Math.max(0, count - 1) }, () => gap)
  }
  const spec = FACTORY_SPECS.find((s) => s.id === id)
  const studio = (spec?.width.value ?? 3) + (spec?.extraRight ?? 0)
  const tight = Math.max(drawingBox(id).w + 1.15, studio)
  const loose = tight + 1.1
  const gaps: number[] = []
  for (let i = 0; i < count - 1; i++) {
    const withinPair = perStand > 1 && i % perStand < perStand - 1
    gaps.push(withinPair ? tight : perStand > 1 ? loose : tight)
  }
  return gaps
}

function plotFrom(name: string, rows: Row[], specs: InstrumentSpec[]): Plot {
  const placements = rows.flatMap((row) =>
    arcGaps({
      ...row,
      gaps: playerGaps(row.instrumentId, row.count, row.perStand),
      cx: 0,
      cy: 0,
    }),
  )
  const stage: Stage = {
    width: 40,
    depth: 30,
    units: 'ft',
    shape: 'rectangle',
    frontWidth: 40,
    curve: 0,
    grid: 1,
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

const standMeta = iconMeta('music-stand')
const standBeyond = standMeta ? iconBox(standMeta).ay : 0.85

function backReach(id: string): number {
  return drawingBox(deskPlayer(id) ?? id).back
}

function forwardReach(id: string): number {
  const player = deskPlayer(id) ?? id
  const box = drawingBox(player)
  if (player === 'harp' || player === 'piano') return box.front
  return box.front + 2 + standBeyond
}

/** Next arc, far enough that the outer stand clears the inner chair back. */
function behind(innerR: number, innerId: string, outerId: string): number {
  return innerR + backReach(innerId) + forwardReach(outerId) + 1.35
}

const front = 20
const vnBack = behind(front, 'violin-desk', 'violin-desk')
const vcBack = behind(front, 'cello-desk', 'cello-desk')
const bass = behind(vcBack, 'cello-desk', 'string-bass')
const bassBack = behind(bass, 'string-bass', 'string-bass')
const seconds = behind(vnBack, 'violin-desk', 'violin-desk')
const secondsBack = behind(seconds, 'violin-desk', 'violin-desk')
const viola = Math.max(seconds, behind(vcBack, 'cello-desk', 'viola-desk'))
const violaBack = behind(viola, 'viola-desk', 'viola-desk')
const winds = behind(Math.max(secondsBack, violaBack, bassBack), 'viola-desk', 'flute')
const winds2 = behind(winds, 'flute', 'clarinet')
const horns = behind(winds2, 'clarinet', 'horn')
const brass = behind(Math.max(vcBack, bass), 'string-bass', 'trumpet')
const brass2 = behind(brass, 'trumpet', 'trombone')
const brass3 = behind(brass2, 'trombone', 'tuba')
const harpR = behind(violaBack, 'viola-desk', 'harp')
const pianoR = behind(bass, 'string-bass', 'piano')
const drums = behind(Math.max(horns, brass3, pianoR + 8), 'horn', 'timpani')

export const BUILTIN_TEMPLATES: BuiltInTemplate[] = [
  {
    id: 'strings-10-8-6-6-4',
    name: 'Standard strings 10-8-6-6-4',
    blurb: '1st and 2nd violins, violas, cellos, and basses on arcs around the conductor.',
    build: (specs) =>
      plotFrom(
        'Standard strings 10-8-6-6-4',
        [
          { instrumentId: 'violin-desk', section: '1st Violin', count: 3, perStand: 1, radius: front, centerDeg: -42 },
          { instrumentId: 'violin-desk', section: '1st Violin', count: 2, perStand: 1, radius: vnBack, centerDeg: -42 },
          { instrumentId: 'cello-desk', section: 'Cello', count: 2, perStand: 1, radius: front, centerDeg: 36 },
          { instrumentId: 'cello-desk', section: 'Cello', count: 1, perStand: 1, radius: vcBack, centerDeg: 36 },
          { instrumentId: 'string-bass', section: 'Bass', count: 2, perStand: 1, radius: bass, centerDeg: 58 },
          { instrumentId: 'string-bass', section: 'Bass', count: 2, perStand: 1, radius: bassBack, centerDeg: 58 },
          { instrumentId: 'violin-desk', section: '2nd Violin', count: 2, perStand: 1, radius: seconds, centerDeg: -34 },
          { instrumentId: 'violin-desk', section: '2nd Violin', count: 2, perStand: 1, radius: secondsBack, centerDeg: -34 },
          { instrumentId: 'viola-desk', section: 'Viola', count: 2, perStand: 1, radius: viola, centerDeg: 6 },
          { instrumentId: 'viola-desk', section: 'Viola', count: 1, perStand: 1, radius: violaBack, centerDeg: 6 },
        ],
        specs,
      ),
  },
  {
    id: 'full-orchestra',
    name: 'Full orchestra',
    blurb: 'Strings, woodwinds, horns, brass, harp, piano, and timpani on concentric arcs.',
    build: (specs) =>
      plotFrom(
        'Full orchestra',
        [
          { instrumentId: 'violin-desk', section: '1st Violin', count: 3, perStand: 1, radius: front, centerDeg: -42 },
          { instrumentId: 'violin-desk', section: '1st Violin', count: 2, perStand: 1, radius: vnBack, centerDeg: -42 },
          { instrumentId: 'cello-desk', section: 'Cello', count: 2, perStand: 1, radius: front, centerDeg: 36 },
          { instrumentId: 'cello-desk', section: 'Cello', count: 1, perStand: 1, radius: vcBack, centerDeg: 36 },
          { instrumentId: 'string-bass', section: 'Bass', count: 2, perStand: 1, radius: bass, centerDeg: 62 },
          { instrumentId: 'string-bass', section: 'Bass', count: 2, perStand: 1, radius: bassBack, centerDeg: 62 },
          { instrumentId: 'violin-desk', section: '2nd Violin', count: 2, perStand: 1, radius: seconds, centerDeg: -34 },
          { instrumentId: 'violin-desk', section: '2nd Violin', count: 2, perStand: 1, radius: secondsBack, centerDeg: -34 },
          { instrumentId: 'viola-desk', section: 'Viola', count: 2, perStand: 1, radius: viola, centerDeg: 4 },
          { instrumentId: 'viola-desk', section: 'Viola', count: 1, perStand: 1, radius: violaBack, centerDeg: 4 },
          { instrumentId: 'harp', section: 'Harp', count: 1, perStand: 1, radius: harpR, centerDeg: 18 },
          { instrumentId: 'flute', section: 'Flute', count: 3, perStand: 1, radius: winds, centerDeg: -28 },
          { instrumentId: 'oboe', section: 'Oboe', count: 2, perStand: 1, radius: winds, centerDeg: -8 },
          { instrumentId: 'clarinet', section: 'Clarinet', count: 3, perStand: 1, radius: winds2, centerDeg: -26 },
          { instrumentId: 'bassoon', section: 'Bassoon', count: 3, perStand: 1, radius: winds2, centerDeg: -6 },
          { instrumentId: 'horn', section: 'Horn', count: 5, perStand: 1, radius: horns, centerDeg: -16 },
          { instrumentId: 'trumpet', section: 'Trumpet', count: 3, perStand: 1, radius: brass, centerDeg: 36 },
          { instrumentId: 'trombone', section: 'Trombone', count: 3, perStand: 1, radius: brass2, centerDeg: 34 },
          { instrumentId: 'tuba', section: 'Tuba', count: 1, perStand: 1, radius: brass3, centerDeg: 48 },
          { instrumentId: 'piano', section: 'Piano', count: 1, perStand: 1, radius: pianoR, centerDeg: 82 },
          { instrumentId: 'timpani', section: 'Timpani', count: 1, perStand: 1, radius: drums, centerDeg: 18 },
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
          { instrumentId: 'violin-desk', section: '1st Violin', count: 2, perStand: 1, radius: front, centerDeg: -40 },
          { instrumentId: 'violin-desk', section: '1st Violin', count: 2, perStand: 1, radius: vnBack, centerDeg: -40 },
          { instrumentId: 'cello-desk', section: 'Cello', count: 2, perStand: 1, radius: front, centerDeg: 34 },
          { instrumentId: 'string-bass', section: 'Bass', count: 2, perStand: 1, radius: bass, centerDeg: 62 },
          { instrumentId: 'violin-desk', section: '2nd Violin', count: 2, perStand: 1, radius: seconds, centerDeg: -34 },
          { instrumentId: 'violin-desk', section: '2nd Violin', count: 1, perStand: 1, radius: secondsBack, centerDeg: -34 },
          { instrumentId: 'viola-desk', section: 'Viola', count: 2, perStand: 1, radius: viola, centerDeg: 8 },
          { instrumentId: 'flute', section: 'Flute', count: 2, perStand: 1, radius: winds, centerDeg: -26 },
          { instrumentId: 'oboe', section: 'Oboe', count: 2, perStand: 1, radius: winds, centerDeg: -6 },
          { instrumentId: 'clarinet', section: 'Clarinet', count: 2, perStand: 1, radius: winds2, centerDeg: -24 },
          { instrumentId: 'bassoon', section: 'Bassoon', count: 2, perStand: 1, radius: winds2, centerDeg: -4 },
          { instrumentId: 'horn', section: 'Horn', count: 2, perStand: 1, radius: horns, centerDeg: -14 },
        ],
        specs,
      ),
  },
]
