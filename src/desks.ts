import { FACTORY_SPECS } from './factory'
import type { InstrumentSpec, Placement } from './types'

/** One palette item: two players of an instrument and Alan's shared stand. */
export const DESK_PLAYER: Record<string, string> = {
  'violin-desk': 'violin',
  'viola-desk': 'viola',
  'cello-desk': 'cello',
}

/** Instruments Alan asked to drop. Saved plots skip these instead of crashing. */
export const RETIRED_INSTRUMENTS = new Set(['podium', 'conductor-stand', 'generic', 'celeste'])

export function isDesk(id: string): boolean {
  return id in DESK_PLAYER
}

export function deskPlayer(id: string): string | undefined {
  return DESK_PLAYER[id]
}

export interface DeskParts {
  player: string
  gap: number
  distance: number
  rotation: number
  left: { x: number; y: number }
  right: { x: number; y: number }
  stand: { x: number; y: number }
}

function axes(rotationDeg: number): { front: { x: number; y: number }; right: { x: number; y: number } } {
  const t = (rotationDeg * Math.PI) / 180
  return {
    front: { x: -Math.sin(t), y: -Math.cos(t) },
    right: { x: -Math.cos(t), y: Math.sin(t) },
  }
}

function playerSpec(specs: InstrumentSpec[] | undefined, player: string): InstrumentSpec | undefined {
  return (specs ?? FACTORY_SPECS).find((s) => s.id === player)
}

/** Seat pair and stand, using the current side spacing and stand distance for that instrument. */
export function deskParts(placement: Placement, specs?: InstrumentSpec[]): DeskParts | null {
  const player = deskPlayer(placement.instrumentId)
  if (!player) return null
  const spec = playerSpec(specs, player)
  const gap = spec?.width.value ?? 3
  const distance = spec && spec.standDistance > 0 ? spec.standDistance : 2
  const { front, right } = axes(placement.rotation)
  const half = gap / 2
  return {
    player,
    gap,
    distance,
    rotation: placement.rotation,
    left: { x: placement.x - right.x * half, y: placement.y - right.y * half },
    right: { x: placement.x + right.x * half, y: placement.y + right.y * half },
    stand: { x: placement.x + front.x * distance, y: placement.y + front.y * distance },
  }
}

/** The two seats, sharing the desk id so warnings belong to the unit. */
export function deskMembers(placement: Placement, specs?: InstrumentSpec[]): Placement[] {
  const parts = deskParts(placement, specs)
  if (!parts) return [placement]
  const base: Placement = {
    ...placement,
    instrumentId: parts.player,
    standId: null,
    noStand: true,
  }
  return [
    { ...base, x: parts.left.x, y: parts.left.y },
    { ...base, x: parts.right.x, y: parts.right.y },
  ]
}
