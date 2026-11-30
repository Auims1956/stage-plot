/**
 * Alan's Universal Spacing for Orchestra.
 * Change these inches in one place. Everything else reads them.
 *
 * Stand distance is from the chair's front edge (toward the conductor) to the
 * stand's near edge (the lip, toward the player). The stand is 12 in deep, so
 * its far edge is 12 in beyond that. There is no extra gap before the next row:
 * the next chair's back sits directly behind the stand in front.
 * Row pitch, stand to stand, is chair depth + near-edge gap + stand depth.
 *
 * Violins, violas, cellos, trumpets, trombones, and tubas: chair 18 x 24 in,
 * 24 in edge gap (42 in center to center), near edge 24 in, rows 60 in.
 * Woodwinds and horns: chair 24 in square, 18 in edge gap (42 in center to
 * center), near edge 18 in, rows 54 in.
 * Basses: stool 24 in square, 24 in edge gap (48 in center to center), near
 * edge 24 in, rows 60 in.
 */

export const STAND_DEPTH_INCHES = 12
export const CHAIR_DEPTH_INCHES = 24

const INCH = 1 / 12

export const STAND_DEPTH_FEET = STAND_DEPTH_INCHES * INCH
export const CHAIR_DEPTH_FEET = CHAIR_DEPTH_INCHES * INCH

export type SpacingFamily = 'strings' | 'basses' | 'woodwinds' | 'brass'

/** Edge-to-edge chair gap, and chair-front to the stand's near edge, in inches. */
export const FAMILY_INCHES: Record<
  SpacingFamily,
  { chairWidth: number; chairGap: number; standFromChairFront: number }
> = {
  strings: { chairWidth: 18, chairGap: 24, standFromChairFront: 24 },
  basses: { chairWidth: 24, chairGap: 24, standFromChairFront: 24 },
  woodwinds: { chairWidth: 24, chairGap: 18, standFromChairFront: 18 },
  brass: { chairWidth: 18, chairGap: 24, standFromChairFront: 24 },
}

const STRINGS = new Set(['violin', 'violin-female', 'viola', 'cello', 'violin-desk', 'viola-desk', 'cello-desk'])
const BASSES = new Set(['string-bass'])
const WINDS = new Set(['flute', 'oboe', 'clarinet', 'bass-clarinet', 'bassoon', 'contrabassoon', 'horn'])
const BRASS = new Set(['trumpet', 'trombone', 'tuba'])

export function familyOf(id: string): SpacingFamily | null {
  if (STRINGS.has(id)) return 'strings'
  if (BASSES.has(id)) return 'basses'
  if (WINDS.has(id)) return 'woodwinds'
  if (BRASS.has(id)) return 'brass'
  return null
}

/** Chair footprint used for spacing. The drawn figure is not resized. */
export function chairWidthFeet(family: SpacingFamily): number {
  return FAMILY_INCHES[family].chairWidth * INCH
}

export function chairDepthFeet(family: SpacingFamily): number {
  void family
  return CHAIR_DEPTH_FEET
}

/** Center-to-center of neighboring chairs. Strings, winds, horns, and brass are 3.5 ft. Basses are 4 ft. */
export function sideCenterFeet(family: SpacingFamily): number {
  return (FAMILY_INCHES[family].chairWidth + FAMILY_INCHES[family].chairGap) * INCH
}

/** Feet from the chair's front edge to the stand's near edge. */
export function standFromChairFrontFeet(family: SpacingFamily): number {
  return FAMILY_INCHES[family].standFromChairFront * INCH
}

/**
 * Chair-center to chair-center of the next row. Also the stand-to-stand pitch.
 * Strings, basses, and brass are 5 ft. Woodwinds and horns are 4.5 ft.
 */
export function rowPitchFeet(family: SpacingFamily): number {
  const stand = FAMILY_INCHES[family].standFromChairFront
  return (CHAIR_DEPTH_INCHES + stand + STAND_DEPTH_INCHES) * INCH
}

/**
 * Player anchor (chair center) to the stand lip, along the facing direction.
 * `nearEdgeFromChairFrontFeet` is the near edge, so the lip is that far past the chair front.
 */
/** Share of the stand drawing that sits upstage of the lip, toward the player. */
export const STAND_TOWARD_PLAYER_FEET = (340 - 188) / 340

/**
 * Player anchor to the stand's lip. The lip is just downstage of the near edge,
 * because the drawing's foot extends past the ledge toward the player.
 */
export function anchorToStandLipFeet(nearEdgeFromChairFrontFeet: number): number {
  return CHAIR_DEPTH_FEET / 2 + nearEdgeFromChairFrontFeet + STAND_TOWARD_PLAYER_FEET
}

/** Spacing footprint centered on the player anchor. Others stay a 24 in square. */
export function chairClearanceFeet(id: string): { x: number; y: number; w: number; h: number } {
  const family = familyOf(id)
  const w = family ? chairWidthFeet(family) : 2
  const d = family ? chairDepthFeet(family) : 2
  return { x: -w / 2, y: -d / 2, w, h: d }
}

export function rowPitchFeetFor(id: string): number | null {
  const family = familyOf(id)
  return family ? rowPitchFeet(family) : null
}

export function sideCenterFeetFor(id: string): number | null {
  const family = familyOf(id)
  return family ? sideCenterFeet(family) : null
}
