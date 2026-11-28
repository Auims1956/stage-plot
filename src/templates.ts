import { cloneSpecs, FACTORY_SPECS } from './factory'
import { iconCorners } from './geometry'
import { chairWidthFeet, deskPlayer, stringRowStep, rowSeparation } from './desks'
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

/**
 * Conductor stays at the bottom middle. The stage is the drawing's footprint
 * plus a small apron, with no riser or other shaded zone.
 */
function fitStage(plot: Plot): Plot {
  const b = boundsOf(plot)
  const margin = 2
  const apron = 2.5
  const half = Math.max(-b.minX + margin, b.maxX + margin, 18)
  const width = 2 * Math.ceil(half)
  const dx = width / 2
  const dy = apron - b.minY
  const depth = 2 * Math.ceil((b.maxY + dy + margin) / 2)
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
  return {
    ...plot,
    stage,
    placements: plot.placements.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
    labels: [],
  }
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
    const spec = FACTORY_SPECS.find((s) => s.id === player)
    const internal = chairWidthFeet(player) + 2
    const drawn = drawingBox(player).w
    // Neighboring desks: Alan's side spacing, or the drawing width when the art is wider than the table.
    const side = Math.max(spec?.width.value ?? 2.75, drawn + 1.7)
    const gap = internal + side
    return Array.from({ length: Math.max(0, count - 1) }, () => gap)
  }
  const spec = FACTORY_SPECS.find((s) => s.id === id)
  const studio = (spec?.width.value ?? 3) + (spec?.extraRight ?? 0)
  const tight = Math.max(drawingBox(id).w + 0.45, studio)
  const loose = tight + 0.8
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

/**
 * Seating chart, conductor at the origin looking upstage.
 * Negative degrees are stage left. Radii are seat-to-conductor distance.
 * Each step is Alan's row spacing, opened up only where the stand and the
 * drawing in front of it need the room.
 */
const r1 = 32
const r2 = r1 + stringRowStep(['violin-desk', 'cello-desk'], ['violin-desk', 'viola-desk'], FACTORY_SPECS)
const rBass = r2 + stringRowStep(['viola-desk', 'cello-desk'], ['string-bass'], FACTORY_SPECS)
const rWind = r2 + rowSeparation(['violin-desk', 'viola-desk'], ['flute', 'oboe'], FACTORY_SPECS)
const rWind2 = rWind + rowSeparation(['flute', 'oboe'], ['clarinet', 'bassoon'], FACTORY_SPECS)
const rBack = rWind2 + rowSeparation(['clarinet', 'bassoon'], ['horn', 'trumpet', 'trombone'], FACTORY_SPECS)
const rPerc = rBack + rowSeparation(['horn', 'trumpet', 'trombone'], ['timpani', 'snare-drum', 'cymbals', 'bass-drum'], FACTORY_SPECS)

function arc(instrumentId: string, section: string, count: number, radius: number, centerDeg: number): Row {
  return { instrumentId, section, count, perStand: 1, radius, centerDeg }
}

function spanDeg(id: string, count: number, radius: number): number {
  const gaps = playerGaps(id, count, 1)
  const rad = gaps.reduce((sum, gap) => sum + 2 * Math.asin(Math.min(0.99, gap / (2 * radius))), 0)
  return (rad * 180) / Math.PI
}

/** Degrees past the end anchor taken by the drawing, including a desk's outer chair. */
function overhangDeg(id: string, radius: number): number {
  const player = deskPlayer(id)
  const drawn = drawingBox(player ?? id).w / 2
  const outerChair = player ? (chairWidthFeet(player) + 2) / 2 : 0
  return ((outerChair + drawn + 0.45) / radius) * (180 / Math.PI)
}

/**
 * Lay groups left to right on one arc. `startDeg` is the left edge of the first drawing.
 * Returns the rows and the degree where the next group could start.
 */
function rank(
  radius: number,
  groups: { id: string; section: string; count: number }[],
  startDeg: number,
): { rows: Row[]; endDeg: number } {
  const rows: Row[] = []
  let cursor = startDeg
  for (const group of groups) {
    const span = spanDeg(group.id, group.count, radius)
    const hang = overhangDeg(group.id, radius)
    const center = cursor + hang + span / 2
    rows.push(arc(group.id, group.section, group.count, radius, center))
    cursor += hang + span + hang + 1.5
  }
  return { rows, endDeg: cursor }
}

function stringRows(): Row[] {
  const frontLeft = rank(r1, [{ id: 'violin-desk', section: '1st Violin', count: 3 }], -52)
  const frontRight = rank(r1, [{ id: 'cello-desk', section: 'Cello', count: 3 }], 12)
  const behind = rank(
    r2,
    [
      { id: 'violin-desk', section: '1st Violin', count: 2 },
      { id: 'violin-desk', section: '2nd Violin', count: 4 },
      { id: 'viola-desk', section: 'Viola', count: 3 },
    ],
    -50,
  )
  const basses = rank(rBass, [{ id: 'string-bass', section: 'Bass', count: 4 }], 46)
  return [...frontLeft.rows, ...frontRight.rows, ...behind.rows, ...basses.rows]
}

function chamberStringRows(): Row[] {
  const frontLeft = rank(r1, [{ id: 'violin-desk', section: '1st Violin', count: 2 }], -48)
  const frontRight = rank(r1, [{ id: 'cello-desk', section: 'Cello', count: 2 }], 14)
  const behind = rank(
    r2,
    [
      { id: 'violin-desk', section: '1st Violin', count: 2 },
      { id: 'violin-desk', section: '2nd Violin', count: 3 },
      { id: 'viola-desk', section: 'Viola', count: 2 },
    ],
    -48,
  )
  const basses = rank(rBass, [{ id: 'string-bass', section: 'Bass', count: 2 }], 44)
  return [...frontLeft.rows, ...frontRight.rows, ...behind.rows, ...basses.rows]
}

export const BUILTIN_TEMPLATES: BuiltInTemplate[] = [
  {
    id: 'strings-10-8-6-6-4',
    name: 'Standard strings 10-8-6-6-4',
    blurb: '1st violins left, 2nds and violas center, cellos right, basses behind the cellos.',
    build: (specs) => plotFrom('Standard strings 10-8-6-6-4', stringRows(), specs),
  },
  {
    id: 'full-orchestra',
    name: 'Full orchestra',
    blurb: 'Strings in front, winds in two center rows, horns left and brass right, percussion across the back. Harp and piano sit at the left.',
    build: (specs) =>
      plotFrom(
        'Full orchestra',
        [
          ...stringRows(),
          ...rank(rWind, [
            { id: 'flute', section: 'Flute', count: 3 },
            { id: 'oboe', section: 'Oboe', count: 2 },
          ], -22).rows,
          ...rank(rWind2, [
            { id: 'clarinet', section: 'Clarinet', count: 3 },
            { id: 'bassoon', section: 'Bassoon', count: 3 },
          ], -24).rows,
          ...rank(rBack, [{ id: 'horn', section: 'Horn', count: 5 }], -48).rows,
          ...rank(rBack, [
            { id: 'trumpet', section: 'Trumpet', count: 3 },
            { id: 'trombone', section: 'Trombone', count: 3 },
            { id: 'tuba', section: 'Tuba', count: 1 },
          ], 6).rows,
          ...rank(rPerc, [
            { id: 'cymbals', section: 'Percussion', count: 1 },
            { id: 'snare-drum', section: 'Percussion', count: 1 },
            { id: 'timpani', section: 'Timpani', count: 1 },
            { id: 'bass-drum', section: 'Percussion', count: 1 },
          ], -16).rows,
          arc('harp', 'Harp', 1, r1 + 8, -62),
          arc('piano', 'Piano', 1, r1 + 18, -66),
        ],
        specs,
      ),
  },
  {
    id: 'chamber',
    name: 'Chamber orchestra',
    blurb: 'Strings 8-6-4-4-2 with double winds and two horns, on the same arcs as the full orchestra.',
    build: (specs) =>
      plotFrom(
        'Chamber orchestra',
        [
          ...chamberStringRows(),
          ...rank(rWind, [
            { id: 'flute', section: 'Flute', count: 2 },
            { id: 'oboe', section: 'Oboe', count: 2 },
          ], -18).rows,
          ...rank(rWind2, [
            { id: 'clarinet', section: 'Clarinet', count: 2 },
            { id: 'bassoon', section: 'Bassoon', count: 2 },
          ], -18).rows,
          ...rank(rBack, [{ id: 'horn', section: 'Horn', count: 2 }], -28).rows,
        ],
        specs,
      ),
  },
]
