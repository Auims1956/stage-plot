export type Unit = 'ft' | 'm'
export type StageShape = 'rectangle' | 'trapezoid' | 'curved'
export type SnapMode = 'off' | 'grid' | 'foot' | 'fine'
export type Category = 'strings' | 'woodwinds' | 'brass' | 'percussion' | 'keyboards' | 'other'
export type SpaceMode = 'row' | 'block' | 'none'

export interface Range {
  min: number
  max: number
  value: number
}

export interface InstrumentSpec {
  id: string
  name: string
  short: string
  category: Category
  /** Center-to-center side spacing, or block width for large instruments. */
  width: Range
  /** Center-to-center row spacing, or block depth. */
  depth: Range
  /** Informational area in square feet. */
  area: Range
  playersPerStand: number
  standDistance: number
  usesStand: boolean
  extraRight: number
  bellBack: number
  bellRight: number
  slideFront: number
  spaceMode: SpaceMode
  notes: string
}

export interface Placement {
  id: string
  instrumentId: string
  x: number
  y: number
  /** Degrees. 0 faces downstage. Positive is clockwise on screen. */
  rotation: number
  faceConductor: boolean
  section: string
  standId: string | null
  /** Ungrouped desk players keep their own stand item and do not grow another. */
  noStand?: boolean
  /** Alternate drawing. Female violin art can be used for violin or viola. */
  figure?: 'female'
  /** Optional size for the percussion area zone. */
  w?: number
  d?: number
}

export interface LabelItem {
  id: string
  x: number
  y: number
  kind: 'section' | 'text'
  section?: string
  text: string
  /** Which side of (x, y) the words grow toward. Defaults to centered. */
  align?: 'start' | 'middle' | 'end'
}

export interface Riser {
  id: string
  name: string
  x: number
  y: number
  w: number
  d: number
  heightIn: number
}

export interface Stage {
  width: number
  depth: number
  units: Unit
  shape: StageShape
  frontWidth: number
  curve: number
  grid: number
  showGrid: boolean
  risers: Riser[]
}

export interface TitleInfo {
  project: string
  studio: string
  date: string
  notes: string
}

export interface Plot {
  id: string
  name: string
  updatedAt: string
  stage: Stage
  placements: Placement[]
  labels: LabelItem[]
  hiddenSections: string[]
  title: TitleInfo
  specs: InstrumentSpec[]
  conductorCentered: boolean
}

export interface UserTemplate {
  id: string
  name: string
  plot: Plot
}

export interface Warning {
  id: string
  level: 'amber' | 'red'
  reason: string
}

export const FT_PER_M = 3.280839895
export const M_PER_FT = 0.3048

export function uid(): string {
  return crypto.randomUUID()
}

export function today(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000
}
