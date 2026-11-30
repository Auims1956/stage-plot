import { cloneSpecs, FACTORY_SPECS } from './factory'
import type { Placement, Plot } from './types'

/**
 * Alan's current orchestra, slightly off his gaps, so Spacing can nudge it
 * without rebuilding the arcs.
 * Conductor at the bottom center, facing upstage.
 */
export function alanLayout(specs = FACTORY_SPECS): Plot {
  const stage = {
    width: 108,
    depth: 58,
    units: 'ft' as const,
    shape: 'rectangle' as const,
    frontWidth: 108,
    curve: 0,
    grid: 1,
    showGrid: true,
    risers: [],
  }
  const placements: Placement[] = [
    seat('cond', 'conductor-unit', 54, 5, 180, '', false),
    // Bottom left: four violin desks facing right, players stacked upstage/downstage, stand toward the conductor.
    seat('v1', 'violin-desk', 10, 14.2, -90, '1st Violin'),
    seat('v2', 'violin-desk', 15.3, 13.8, -90, '1st Violin'),
    seat('v3', 'violin-desk', 20.7, 14.4, -90, '1st Violin'),
    seat('v4', 'violin-desk', 25.9, 13.9, -90, '1st Violin'),
    // Three more of the same, still left of the conductor.
    seat('v5', 'violin-desk', 33, 14.3, -88, '2nd Violin'),
    seat('v6', 'violin-desk', 38.4, 13.7, -90, '2nd Violin'),
    seat('v7', 'violin-desk', 43.6, 14.4, -92, '2nd Violin'),
    // Above left: three violin desks on a shallow arc, stand in front.
    seat('a1', 'violin-desk', 16, 30, facing(16, 30), 'Violin arc'),
    seat('a2', 'violin-desk', 23.2, 33.4, facing(23.2, 33.4), 'Violin arc'),
    seat('a3', 'violin-desk', 30.4, 35.2, facing(30.4, 35.2), 'Violin arc'),
    // Bottom right: cello desks facing left, stand on the conductor side.
    seat('c1', 'cello-desk', 68, 14.3, 90, 'Cello'),
    seat('c2', 'cello-desk', 73.3, 13.7, 90, 'Cello'),
    seat('c3', 'cello-desk', 78.5, 14.5, 88, 'Cello'),
    // Above right: viola desks on an angled arc.
    seat('o1', 'viola-desk', 62, 32.5, facing(62, 32.5), 'Viola'),
    seat('o2', 'viola-desk', 69.2, 35.6, facing(69.2, 35.6), 'Viola'),
    seat('o3', 'viola-desk', 76.4, 37.2, facing(76.4, 37.2), 'Viola'),
    seat('o4', 'viola-desk', 83.6, 35.4, facing(83.6, 35.4), 'Viola'),
    // Far right: basses in a column, facing left.
    seat('b1', 'string-bass', 98, 22, 90, 'Bass'),
    seat('b2', 'string-bass', 98.2, 26.3, 90, 'Bass'),
    seat('b3', 'string-bass', 97.8, 30.4, 90, 'Bass'),
    // Top center: woodwinds facing the conductor, each with a stand in front.
    seat('f1', 'flute', 46, 48, 0, 'Flute'),
    seat('f2', 'flute', 49.8, 48.2, 0, 'Flute'),
    seat('f3', 'flute', 53.5, 47.8, 0, 'Flute'),
    seat('f4', 'flute', 57.1, 48.1, 0, 'Flute'),
  ]
  return {
    id: 'alan-layout',
    name: 'Alan layout',
    updatedAt: '2026-11-30T00:00:00.000Z',
    stage,
    placements,
    labels: [],
    hiddenSections: [],
    title: { project: 'Alan layout', studio: '', date: '2026-11-30', notes: '' },
    specs: cloneSpecs(specs),
    conductorCentered: false,
  }
}

function seat(
  id: string,
  instrumentId: string,
  x: number,
  y: number,
  rotation: number,
  section: string,
  faceConductor = false,
): Placement {
  return { id, instrumentId, x, y, rotation, faceConductor, section, standId: null }
}

/** Rotation whose front points from (x, y) toward the conductor at (54, 5). */
function facing(x: number, y: number): number {
  const fx = 54 - x
  const fy = 5 - y
  const len = Math.hypot(fx, fy) || 1
  return (Math.atan2(-fx / len, -fy / len) * 180) / Math.PI
}
