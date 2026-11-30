import { chairDepthFeet, chairWidthFeet } from '../spacingRules'
import { CHAIR_FEET, ICON_META, REFERENCE_ID, type IconMeta } from './manifest'

const files = import.meta.glob('./assets/*.svg', {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>

const full = new Map<string, string>()
const inners = new Map<string, string>()
for (const [path, raw] of Object.entries(files)) {
  const id = path.split('/').pop()?.replace(/\.svg$/, '') ?? ''
  full.set(id, raw)
  inners.set(
    id,
    raw.replace(/<\?xml[^>]*>/, '').replace(/<svg[^>]*>/, '').replace(/<\/svg>\s*$/, ''),
  )
}

export type { IconMeta }
export { CHAIR_FEET, ICON_META, REFERENCE_ID }

export function iconMeta(id: string): IconMeta | undefined {
  return ICON_META[id]
}

/** Female violin drawing can stand in for a violin or a viola. */
export function resolveIconId(instrumentId: string, figure?: string): string {
  if (figure === 'female' && (instrumentId === 'violin' || instrumentId === 'viola')) return 'violin-female'
  return instrumentId
}

export function iconInner(id: string): string | undefined {
  return inners.get(id)
}

export function iconDataUrl(id: string): string | undefined {
  const raw = full.get(id)
  if (!raw) return undefined
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}`
}

/** Feet per SVG unit, from the measured chair, shoulder span, or desk. */
export function feetPerUnit(meta: IconMeta): number {
  if (meta.spanUnits <= 0) return 1 / 12
  return meta.spanFeet / meta.spanUnits
}

export interface IconBox {
  w: number
  h: number
  ax: number
  ay: number
}

/**
 * Chair rectangle in the art, SVG units. The bottom edge is the front of the seat.
 * Every traced player was drawn at the same human scale, so one feet-per-unit
 * (the violin's) is used for all of them. The violin chair is 18 by 24 in.
 */
const CHAIR_FRAME: Record<string, { x: number; y: number; w: number; h: number }> = {
  violin: { x: 210, y: 12, w: 860, h: 1360 },
  'violin-female': { x: 205, y: 12, w: 860, h: 1360 },
  viola: { x: 230, y: 14, w: 950, h: 1500 },
  flute: { x: 290, y: 12, w: 820, h: 1320 },
  oboe: { x: 120, y: 12, w: 820, h: 1360 },
  clarinet: { x: 125, y: 12, w: 820, h: 1360 },
  'bass-clarinet': { x: 185, y: 60, w: 820, h: 1360 },
  bassoon: { x: 185, y: 12, w: 830, h: 1360 },
  contrabassoon: { x: 185, y: 60, w: 820, h: 1360 },
  trumpet: { x: 160, y: 60, w: 820, h: 1360 },
  trombone: { x: 200, y: 30, w: 700, h: 1300 },
  tuba: { x: 220, y: 80, w: 780, h: 1400 },
  cello: { x: 140, y: 400, w: 620, h: 900 },
  'string-bass': { x: 120, y: 480, w: 640, h: 900 },
  horn: { x: 4.32, y: 13.42, w: 21.8, h: 16 },
}

/** Outer width of the drawn head, SVG units. Violin is the reference. */
const HEAD_UNITS: Record<string, number> = {
  violin: 340,
  'violin-female': 340,
  viola: 360,
  cello: 340,
  'string-bass': 340,
  flute: 340,
  oboe: 340,
  clarinet: 340,
  'bass-clarinet': 340,
  bassoon: 340,
  contrabassoon: 340,
  trumpet: 330,
  trombone: 320,
  tuba: 330,
  conductor: 191,
  horn: 7.4,
}

/** Feet per SVG unit. The violin chair is 18 in wide; every other human matches that scale. */
export function playerFeetPerUnit(): { x: number; y: number } {
  const frame = CHAIR_FRAME.violin
  return {
    x: chairWidthFeet('strings') / frame.w,
    y: chairDepthFeet('strings') / frame.h,
  }
}

/**
 * Podium and the score desk stay at this size.
 * The figure drawn on top of them is smaller — see conductorBodyFeetPerUnit.
 */
export function conductorFeetPerUnit(): number {
  const { x } = playerFeetPerUnit()
  return (HEAD_UNITS.violin * x) / HEAD_UNITS.conductor
}

/** Head and shoulders match the violinist. The old figure was about 1.6 times too big. */
export function conductorBodyFeetPerUnit(): number {
  return conductorFeetPerUnit() / 1.6
}

/**
 * Place the drawing so the violinist's chair is 18 by 24 in and every other
 * human is the same size. The chair center sits on the anchor. Feet and the
 * instrument extend past the chair.
 */
export function seatedImageBox(meta: IconMeta, chairW: number, chairD: number): { x: number; y: number; w: number; h: number } {
  const frame = CHAIR_FRAME[meta.id]
  const scale = playerFeetPerUnit()
  // Horn is drawn in its own inch-like units. Match its head to the violinist, uniformly.
  const horn = meta.id === 'horn'
  const fpu = horn ? (HEAD_UNITS.violin * scale.x) / HEAD_UNITS.horn : 0
  const head = HEAD_UNITS[meta.id] ?? HEAD_UNITS.violin
  const fit = !horn && head > 0 ? HEAD_UNITS.violin / head : 1
  const fpuX = horn ? fpu : scale.x * fit
  const fpuY = horn ? fpu : scale.y * fit
  if (!frame) {
    return { x: -chairW / 2, y: -chairD / 2, w: meta.vbW * fpuX, h: meta.vbH * fpuY }
  }
  const cx = frame.x + frame.w / 2
  const seatFront = frame.y + frame.h
  return {
    x: -cx * fpuX,
    y: chairD / 2 - seatFront * fpuY,
    w: meta.vbW * fpuX,
    h: meta.vbH * fpuY,
  }
}

export function iconBox(meta: IconMeta): IconBox {
  const fpu = feetPerUnit(meta)
  return {
    w: meta.vbW * fpu,
    h: meta.vbH * fpu,
    ax: meta.anchorX * fpu,
    ay: meta.anchorY * fpu,
  }
}

/** Reference shoulder width in feet, taken from the violin chair scale. */
export function referenceShoulderFeet(): number {
  const violin = ICON_META[REFERENCE_ID]
  return (violin.shoulderUnits / violin.chairUnits) * CHAIR_FEET
}
