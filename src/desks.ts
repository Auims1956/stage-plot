import { FACTORY_SPECS } from './factory'
import { feetPerUnit, iconBox, iconMeta } from './icons/library'
import type { InstrumentSpec, Placement } from './types'

/** Clear space Alan asked for: between the two chairs, and from the player to the stand lip. */
export const CLEAR_FEET = 2

/**
 * Players whose drawing already has the thing in front of them, or who are not a person.
 * Everyone else gets the music stand baked into the icon.
 */
const NO_BAKED_STAND = new Set([
  'conductor-unit',
  'harp',
  'piano',
  'percussion-area',
  'music-stand',
  'podium',
  'generic',
  'celeste',
  'conductor-stand',
])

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

/** Chair width in feet. The violin chair is the 2 ft reference; other chairs follow the head scale. */
export function chairWidthFeet(playerId: string): number {
  const meta = iconMeta(playerId)
  if (!meta) return 2
  const fpu = feetPerUnit(meta)
  if (meta.chairUnits > 0) return meta.chairUnits * fpu
  if (meta.scale === 'chair') return meta.spanUnits * fpu
  return 2
}

function iconFrontFeet(iconId: string): number {
  const meta = iconMeta(iconId)
  if (!meta) return 1.5
  const box = iconBox(meta)
  return Math.max(0, box.h - box.ay)
}

/** Upstage reach of the drawing from its anchor. For a seated player this is the chair back. */
export function chairUpstageFeet(playerId: string): number {
  const meta = iconMeta(deskPlayer(playerId) ?? playerId)
  if (!meta) return 2
  return iconBox(meta).ay
}

/** How far the stand's audience edge sits downstage of the player anchor. */
export function standAudienceReach(playerId: string, specs?: InstrumentSpec[]): number {
  const id = deskPlayer(playerId) ?? playerId
  const spec = playerSpec(specs, id)
  if (spec && spec.standDistance <= 0 && !isDesk(playerId)) return iconFrontFeet(id)
  const stand = iconMeta('music-stand')
  const pastLip = stand ? iconBox(stand).ay : 0.85
  return iconFrontFeet(id) + clearFeet(spec) + pastLip
}

export const STRING_IDS = new Set([
  'violin',
  'violin-female',
  'viola',
  'cello',
  'string-bass',
  'violin-desk',
  'viola-desk',
  'cello-desk',
])

export function isStringId(id: string): boolean {
  return STRING_IDS.has(id) || STRING_IDS.has(deskPlayer(id) ?? '')
}

/**
 * Extra radius so the back row's stand sits 1 ft behind the front row's chair back.
 * Measured from the upstage edge of the front chair to the downstage edge of the next stand.
 */
export function stringRowStep(frontIds: string[], backIds: string[], specs?: InstrumentSpec[]): number {
  const chair = Math.max(...frontIds.map(chairUpstageFeet))
  const stand = Math.max(...backIds.map((id) => standAudienceReach(id, specs)))
  return chair + stand + 1
}

function drawnWidth(id: string): number {
  const meta = iconMeta(deskPlayer(id) ?? id)
  return meta ? iconBox(meta).w : 3
}

/** Chord between two neighboring anchors, desks included. */
export function neighborGap(a: string, b: string, specs?: InstrumentSpec[]): number {
  const da = deskPlayer(a)
  const db = deskPlayer(b)
  if (da && db) {
    const gapOf = (player: string) => {
      const spec = playerSpec(specs, player)
      return Math.max(spec?.width.value ?? 2.75, drawnWidth(player) + 1.1)
    }
    const internalA = chairWidthFeet(da) + CLEAR_FEET
    const internalB = chairWidthFeet(db) + CLEAR_FEET
    if (da === db) return internalA + gapOf(da)
    return (internalA + internalB) / 2 + (gapOf(da) + gapOf(db)) / 2
  }
  const sa = playerSpec(specs, deskPlayer(a) ?? a)
  const sb = playerSpec(specs, deskPlayer(b) ?? b)
  const table = ((sa?.width.value ?? 3) + (sa?.extraRight ?? 0) + (sb?.width.value ?? 3)) / 2
  return Math.max(table, (drawnWidth(a) + drawnWidth(b)) / 2 + 0.6)
}

/** How much further upstage the next row's anchors sit. Strings use the 1 ft chair-to-stand rule. */
export function rowSeparation(frontIds: string[], backIds: string[], specs?: InstrumentSpec[]): number {
  if (!frontIds.length || !backIds.length) return 6
  const chair = Math.max(...frontIds.map(chairUpstageFeet))
  const stand = Math.max(...backIds.map((id) => standAudienceReach(id, specs)))
  if (frontIds.every(isStringId) && backIds.every(isStringId)) return chair + stand + 1
  const table = Math.max(
    ...backIds.map((id) => playerSpec(specs, deskPlayer(id) ?? id)?.depth.value ?? 4),
  )
  return Math.max(chair + stand + 0.75, table)
}

function drawnIconId(placement: Placement): string {
  if (
    placement.figure === 'female' &&
    (placement.instrumentId === 'violin' || placement.instrumentId === 'viola')
  ) {
    return 'violin-female'
  }
  return placement.instrumentId
}

function clearFeet(spec: InstrumentSpec | undefined): number {
  return spec && spec.standDistance > 0 ? spec.standDistance : CLEAR_FEET
}

/**
 * Anchor-to-lip distance. The lip is the ledge facing the player, and it sits
 * `clear` feet past the downstage edge of the player drawing.
 */
export function standLipDistance(iconId: string, clear = CLEAR_FEET): number {
  return iconFrontFeet(iconId) + clear
}

/** Stand baked into a single player. Null for desks, the conductor, harp, and piano. */
export function playerStand(
  placement: Placement,
  specs?: InstrumentSpec[],
): { x: number; y: number; rotation: number; distance: number } | null {
  if (placement.noStand || isDesk(placement.instrumentId) || NO_BAKED_STAND.has(placement.instrumentId)) return null
  const iconId = drawnIconId(placement)
  if (!iconMeta(iconId)) return null
  const distance = standLipDistance(iconId, clearFeet(playerSpec(specs, placement.instrumentId)))
  const { front } = axes(placement.rotation)
  return {
    x: placement.x + front.x * distance,
    y: placement.y + front.y * distance,
    rotation: placement.rotation,
    distance,
  }
}

/**
 * Two chairs with a 2 ft clear gap between their edges, and one stand centered on the pair.
 * Gap is center-to-center: chair width + 2 ft. The stand lip is 2 ft past the downstage edge.
 */
export function deskParts(placement: Placement, specs?: InstrumentSpec[]): DeskParts | null {
  const player = deskPlayer(placement.instrumentId)
  if (!player) return null
  const spec = playerSpec(specs, player)
  const gap = chairWidthFeet(player) + CLEAR_FEET
  const distance = standLipDistance(player, clearFeet(spec))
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
