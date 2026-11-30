/**
 * Alan's Universal Spacing for Orchestra.
 * Change these inches in one place. Everything else reads them.
 *
 * Chair is a 24 in square footprint. Gaps between chairs are edge to edge.
 * Stand distance is from the chair's front edge (toward the conductor) to the
 * stand's far edge (the edge away from the player). The stand is 12 in deep,
 * so it occupies the 12 in just behind that far edge. Strings and basses:
 * far edge at 24 in, stand from 12 to 24 in. Woodwinds and brass: far edge at
 * 18 in, stand from 6 to 18 in.
 * The next row's stand far edge is 6 in behind the rear edge of the chair in front.
 * Row pitch = chair + stand distance + that 6 in gap.
 */

export const CHAIR_INCHES = 24
export const STAND_DEPTH_INCHES = 12
export const ROW_CLEAR_INCHES = 6

const INCH = 1 / 12

export const CHAIR_FEET = CHAIR_INCHES * INCH
export const STAND_DEPTH_FEET = STAND_DEPTH_INCHES * INCH

export type SpacingFamily = 'strings' | 'basses' | 'woodwinds' | 'brass'

/** Edge-to-edge chair gap, and chair-front to the stand's far edge, in inches. */
export const FAMILY_INCHES: Record<SpacingFamily, { chairGap: number; standFromChairFront: number }> = {
  strings: { chairGap: 24, standFromChairFront: 24 },
  basses: { chairGap: 24, standFromChairFront: 24 },
  woodwinds: { chairGap: 24, standFromChairFront: 18 },
  brass: { chairGap: 18, standFromChairFront: 18 },
}

const STRINGS = new Set(['violin', 'violin-female', 'viola', 'cello', 'violin-desk', 'viola-desk', 'cello-desk'])
const BASSES = new Set(['string-bass'])
const WINDS = new Set(['flute', 'oboe', 'clarinet', 'bass-clarinet', 'bassoon', 'contrabassoon'])
const BRASS = new Set(['horn', 'trumpet', 'trombone', 'tuba'])

export function familyOf(id: string): SpacingFamily | null {
  if (STRINGS.has(id)) return 'strings'
  if (BASSES.has(id)) return 'basses'
  if (WINDS.has(id)) return 'woodwinds'
  if (BRASS.has(id)) return 'brass'
  return null
}

/** Center-to-center of neighboring chairs. Strings, basses, and winds are 4 ft. Brass is 3.5 ft. */
export function sideCenterFeet(family: SpacingFamily): number {
  return (CHAIR_INCHES + FAMILY_INCHES[family].chairGap) * INCH
}

/** Feet from the chair's front edge to the stand's far edge. */
export function standFromChairFrontFeet(family: SpacingFamily): number {
  return FAMILY_INCHES[family].standFromChairFront * INCH
}

/**
 * Chair-center to chair-center of the next row.
 * Strings and basses 4.5 ft. Woodwinds and brass 4 ft.
 */
export function rowPitchFeet(family: SpacingFamily): number {
  const stand = FAMILY_INCHES[family].standFromChairFront
  return (CHAIR_INCHES + stand + ROW_CLEAR_INCHES) * INCH
}

/**
 * Player anchor (chair center) to the stand lip, along the facing direction.
 * The lip is one stand-depth closer to the player than the far edge.
 */
export function anchorToStandLipFeet(farEdgeFromChairFrontFeet: number): number {
  return CHAIR_FEET / 2 + farEdgeFromChairFrontFeet - STAND_DEPTH_FEET
}

export function rowPitchFeetFor(id: string): number | null {
  const family = familyOf(id)
  return family ? rowPitchFeet(family) : null
}

export function sideCenterFeetFor(id: string): number | null {
  const family = familyOf(id)
  return family ? sideCenterFeet(family) : null
}
