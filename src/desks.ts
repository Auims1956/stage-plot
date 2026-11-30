import { FACTORY_SPECS } from './factory'
import { feetPerUnit, iconBox, iconMeta } from './icons/library'
import {
  anchorToStandLipFeet,
  chairWidthFeet as spacingChairWidth,
  familyOf,
  rowPitchFeetFor,
  sideCenterFeet,
  STAND_DEPTH_FEET,
  standFromChairFrontFeet,
} from './spacingRules'
import type { InstrumentSpec, Placement } from './types'

/** Edge-to-edge gap between the two chairs of a string desk. 24 in. */
export const CLEAR_FEET = sideCenterFeet('strings') - spacingChairWidth('strings')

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
  const fromFront = fromChairFrontFeet(id, spec)
  if (fromFront <= 0) return iconFrontFeet(id)
  return anchorToStandLipFeet(fromFront) + standDepthPastLip()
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

/** Chair-center to chair-center for the next row, from the universal table. */
export function stringRowStep(frontIds: string[], backIds: string[], _specs?: InstrumentSpec[]): number {
  void frontIds
  const pitches = backIds.map((id) => rowPitchFeetFor(deskPlayer(id) ?? id)).filter((n): n is number => n != null)
  return pitches.length ? Math.max(...pitches) : 5
}

/** Chord between two neighboring anchors, desks included. */
export function neighborGap(a: string, b: string, specs?: InstrumentSpec[]): number {
  const left = sideCenterFeetForId(a)
  const right = sideCenterFeetForId(b)
  if (left != null && right != null) return Math.max(left, right)
  const sa = playerSpec(specs, deskPlayer(a) ?? a)
  const sb = playerSpec(specs, deskPlayer(b) ?? b)
  return ((sa?.width.value ?? 3) + (sb?.width.value ?? 3)) / 2
}

function sideCenterFeetForId(id: string): number | null {
  const family = familyOf(deskPlayer(id) ?? id)
  if (!family) return null
  const between = sideCenterFeet(family)
  return isDesk(id) ? between * 2 : between
}

/** How much further upstage the next row's anchors sit. */
export function rowSeparation(frontIds: string[], backIds: string[], specs?: InstrumentSpec[]): number {
  if (!backIds.length) return 5
  const pitches = backIds.map((id) => rowPitchFeetFor(deskPlayer(id) ?? id)).filter((n): n is number => n != null)
  if (pitches.length) return Math.max(...pitches)
  const chair = Math.max(...frontIds.map(chairUpstageFeet), 1)
  const stand = Math.max(...backIds.map((id) => standAudienceReach(id, specs)), 1)
  return chair + stand + 0.75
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

function fromChairFrontFeet(iconId: string, spec: InstrumentSpec | undefined): number {
  const family = familyOf(deskPlayer(iconId) ?? iconId)
  if (spec && spec.standDistance > 0) return spec.standDistance
  if (family) return standFromChairFrontFeet(family)
  return 0
}

function standDepthPastLip(): number {
  const stand = iconMeta('music-stand')
  return stand ? iconBox(stand).ay : STAND_DEPTH_FEET / 2
}

/**
 * Anchor-to-lip distance. The lip faces the player. `fromFront` is the near
 * edge of the stand, measured from the front edge of the chair.
 */
export function standLipDistance(iconId: string, fromFront = standFromChairFrontFeet('strings')): number {
  const family = familyOf(deskPlayer(iconId) ?? iconId)
  const inches = fromFront > 0 ? fromFront : family ? standFromChairFrontFeet(family) : 1.5
  return anchorToStandLipFeet(inches)
}

/** Stand baked into a single player. Null for desks, the conductor, harp, and piano. */
export function playerStand(
  placement: Placement,
  specs?: InstrumentSpec[],
): { x: number; y: number; rotation: number; distance: number } | null {
  if (placement.noStand || isDesk(placement.instrumentId) || NO_BAKED_STAND.has(placement.instrumentId)) return null
  const iconId = drawnIconId(placement)
  if (!iconMeta(iconId)) return null
  const spec = playerSpec(specs, placement.instrumentId)
  const distance = standLipDistance(iconId, fromChairFrontFeet(iconId, spec))
  const { front } = axes(placement.rotation)
  return {
    x: placement.x + front.x * distance,
    y: placement.y + front.y * distance,
    rotation: placement.rotation,
    distance,
  }
}

/**
 * Two chairs 18 in wide with a 2 ft clear gap between their edges, and one stand centered on the pair.
 * The stand's near edge is 2 ft past the chair front.
 */
export function deskParts(placement: Placement, specs?: InstrumentSpec[]): DeskParts | null {
  const player = deskPlayer(placement.instrumentId)
  if (!player) return null
  const spec = playerSpec(specs, player)
  const family = familyOf(player) ?? 'strings'
  const gap = sideCenterFeet(family)
  const distance = standLipDistance(player, fromChairFrontFeet(player, spec))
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
