import { cloneSpecs } from './factory'
import { applyFacing, conductorPlacement, syncLabels } from './model'
import type { InstrumentSpec, Placement, Plot, Stage } from './types'
import { today, uid } from './types'

interface RowOpts {
  instrumentId: string
  section: string
  count: number
  x: number
  y: number
  gap: number
  perStand: number
}

/** Players on an arc around the conductor. Spacing is the chord between neighbors. */
function arc(opts: RowOpts & { radius: number; centerDeg: number; cx: number; cy: number }): Placement[] {
  const out: Placement[] = []
  const step =
    opts.count <= 1 ? 0 : 2 * Math.asin(Math.min(0.99, opts.gap / (2 * opts.radius)))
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

function plotFrom(
  name: string,
  stage: Stage,
  placements: Placement[],
  specs: InstrumentSpec[],
  riser: boolean,
): Plot {
  const next: Plot = {
    id: uid(),
    name,
    updatedAt: new Date().toISOString(),
    stage: {
      ...stage,
      risers: riser
        ? [
            {
              id: uid(),
              name: 'Riser',
              x: 3,
              y: stage.depth > 48 ? 20 : stage.depth * 0.48,
              w: stage.width - 6,
              d: stage.depth - (stage.depth > 48 ? 22 : stage.depth * 0.5),
              heightIn: 8,
            },
          ]
        : [],
    },
    placements: [conductorPlacement(stage), ...placements],
    labels: [],
    hiddenSections: [],
    title: { project: name, studio: '', date: today(), notes: '' },
    specs: cloneSpecs(specs),
    conductorCentered: true,
  }
  return syncLabels(applyFacing(next))
}

export interface BuiltInTemplate {
  id: string
  name: string
  blurb: string
  build: (specs: InstrumentSpec[]) => Plot
}

export const BUILTIN_TEMPLATES: BuiltInTemplate[] = [
  {
    id: 'strings-10-8-6-6-4',
    name: 'Standard strings 10-8-6-6-4',
    blurb: '1st and 2nd violins, violas, cellos, and basses, with a riser behind the front row.',
    build: (specs) => {
      const stage: Stage = {
        width: 64,
        depth: 44,
        units: 'ft',
        shape: 'rectangle',
        frontWidth: 64,
        curve: 0,
        grid: 2,
        showGrid: true,
        risers: [],
      }
      const cx = 30
      const cy = 4.5
      const at = (radius: number, centerDeg: number, count: number, gap: number, instrumentId: string, section: string, perStand: number) =>
        arc({ instrumentId, section, count, x: 0, y: 0, gap, perStand, radius, centerDeg, cx, cy })
      const placements = [
        ...at(10.5, -40, 6, 2.75, 'violin', '1st Violin', 2),
        ...at(15, -42, 4, 2.75, 'violin', '1st Violin', 2),
        ...at(11, 34, 4, 3.75, 'cello', 'Cello', 2),
        ...at(16, 32, 2, 3.75, 'cello', 'Cello', 2),
        ...at(14, 62, 2, 4.4, 'string-bass', 'Bass', 1),
        ...at(19, 58, 2, 4.4, 'string-bass', 'Bass', 1),
        ...at(22, -32, 4, 2.75, 'violin', '2nd Violin', 2),
        ...at(26.5, -34, 4, 2.75, 'violin', '2nd Violin', 2),
        ...at(22, 8, 4, 2.75, 'viola', 'Viola', 2),
        ...at(26.5, 6, 2, 2.75, 'viola', 'Viola', 2),
      ]
      return plotFrom('Standard strings 10-8-6-6-4', stage, placements, specs, true)
    },
  },
  {
    id: 'full-orchestra',
    name: 'Full orchestra',
    blurb: 'The scoring layout from the reference plot: strings, winds, brass, harp, piano, and celeste.',
    build: (specs) => {
      const stage: Stage = {
        width: 84,
        depth: 56,
        units: 'ft',
        shape: 'rectangle',
        frontWidth: 84,
        curve: 0,
        grid: 2,
        showGrid: true,
        risers: [],
      }
      const cx = 40
      const cy = 5
      const at = (radius: number, centerDeg: number, count: number, gap: number, instrumentId: string, section: string, perStand: number) =>
        arc({ instrumentId, section, count, x: 0, y: 0, gap, perStand, radius, centerDeg, cx, cy })
      const placements = [
        ...at(10.5, -42, 6, 2.75, 'violin', '1st Violin', 2),
        ...at(15.2, -44, 4, 2.75, 'violin', '1st Violin', 2),
        ...at(11.2, 36, 4, 3.75, 'cello', 'Cello', 2),
        ...at(16.2, 34, 2, 3.75, 'cello', 'Cello', 2),
        ...at(20, 62, 2, 4.4, 'string-bass', 'Bass', 1),
        ...at(25.2, 66, 2, 4.4, 'string-bass', 'Bass', 1),
        ...at(23.5, -34, 4, 2.75, 'violin', '2nd Violin', 2),
        ...at(28.2, -36, 4, 2.75, 'violin', '2nd Violin', 2),
        ...at(24, 6, 4, 2.75, 'viola', 'Viola', 2),
        ...at(28.6, 4, 2, 2.75, 'viola', 'Viola', 2),
        ...at(35, -42, 3, 4, 'flute', 'Flute', 1),
        ...at(35, -14, 2, 3.25, 'oboe', 'Oboe', 1),
        ...at(39.6, -40, 3, 3.25, 'clarinet', 'Clarinet', 1),
        ...at(39.6, -10, 3, 3.25, 'bassoon', 'Bassoon', 1),
        ...at(46, -24, 5, 4, 'horn', 'Horn', 1),
        ...at(36, 40, 3, 3.85, 'trumpet', 'Trumpet', 1),
        ...at(43, 38, 3, 3.85, 'trombone', 'Trombone', 1),
        ...at(46, 54, 1, 4, 'tuba', 'Tuba', 1),
        ...at(22, 18, 1, 5, 'harp', 'Harp', 1),
        ...at(30, 78, 1, 10, 'piano', 'Piano', 1),
        ...at(18, 86, 1, 5, 'celeste', 'Celeste', 1),
      ]
      return plotFrom('Full orchestra', stage, placements, specs, true)
    },
  },
  {
    id: 'chamber',
    name: 'Chamber orchestra',
    blurb: 'Strings 8-6-4-4-2 with double winds and two horns.',
    build: (specs) => {
      const stage: Stage = {
        width: 60,
        depth: 46,
        units: 'ft',
        shape: 'rectangle',
        frontWidth: 60,
        curve: 0,
        grid: 2,
        showGrid: true,
        risers: [],
      }
      const cx = 28
      const cy = 4.5
      const at = (radius: number, centerDeg: number, count: number, gap: number, instrumentId: string, section: string, perStand: number) =>
        arc({ instrumentId, section, count, x: 0, y: 0, gap, perStand, radius, centerDeg, cx, cy })
      const placements = [
        ...at(10, -38, 4, 2.75, 'violin', '1st Violin', 2),
        ...at(14.5, -40, 4, 2.75, 'violin', '1st Violin', 2),
        ...at(11, 32, 4, 3.75, 'cello', 'Cello', 2),
        ...at(15, 58, 2, 4.4, 'string-bass', 'Bass', 1),
        ...at(22, -30, 4, 2.75, 'violin', '2nd Violin', 2),
        ...at(26.5, -28, 2, 2.75, 'violin', '2nd Violin', 2),
        ...at(22, 8, 4, 2.75, 'viola', 'Viola', 2),
        ...at(31, -36, 2, 4, 'flute', 'Flute', 1),
        ...at(31, -12, 2, 3.25, 'oboe', 'Oboe', 1),
        ...at(35.5, -32, 2, 3.25, 'clarinet', 'Clarinet', 1),
        ...at(35.5, -8, 2, 3.25, 'bassoon', 'Bassoon', 1),
        ...at(35.5, 16, 2, 3.85, 'horn', 'Horn', 1),
      ]
      return plotFrom('Chamber orchestra', stage, placements, specs, true)
    },
  },
]
