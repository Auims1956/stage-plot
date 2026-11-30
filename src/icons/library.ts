import { chairWidthFeet } from '../spacingRules'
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
 * The chair drawn in the art, in SVG units: back-left corner, then the seat.
 * Width is the backrest. Height runs from the top of the back to the front
 * edge of the seat. Feet, arms, and the instrument sit outside this rectangle.
 * Violin head, outer edge to outer edge, is the human-size reference.
 */
const CHAIR_FRAME: Record<string, { x: number; y: number; w: number; h: number }> = {
  violin: { x: 223, y: 18, w: 837, h: 1237 },
  'violin-female': { x: 218, y: 18, w: 844, h: 1239 },
  viola: { x: 243, y: 19, w: 927, h: 1388 },
  flute: { x: 298, y: 17, w: 798, h: 1181 },
  oboe: { x: 132, y: 17, w: 792, h: 1216 },
  clarinet: { x: 136, y: 17, w: 790, h: 1217 },
  'bass-clarinet': { x: 198, y: 73, w: 786, h: 1202 },
  bassoon: { x: 197, y: 17, w: 790, h: 1217 },
  contrabassoon: { x: 198, y: 73, w: 786, h: 1202 },
  trumpet: { x: 170, y: 73, w: 790, h: 1212 },
  trombone: { x: 180, y: 40, w: 607, h: 898 },
  tuba: { x: 250, y: 150, w: 598, h: 880 },
  cello: { x: 160, y: 420, w: 542, h: 722 },
  'string-bass': { x: 40, y: 590, w: 619, h: 619 },
  horn: { x: 4.32, y: 13.42, w: 21.8, h: 16 },
}

const VIOLIN_HEAD_UNITS = 386
const CONDUCTOR_HEAD_UNITS = 192

/** Feet per SVG unit for the conductor, so his head matches a violinist's head. */
export function conductorFeetPerUnit(): number {
  const frame = CHAIR_FRAME.violin
  const headFeet = VIOLIN_HEAD_UNITS * (chairWidthFeet('strings') / frame.w)
  return headFeet / CONDUCTOR_HEAD_UNITS
}

/**
 * Place the drawing so the chair in the art is exactly `chairW` by `chairD`.
 * The person and the instrument keep their drawn size relative to that chair
 * and stick out past its edges.
 */
export function seatedImageBox(meta: IconMeta, chairW: number, chairD: number): { x: number; y: number; w: number; h: number } {
  const frame = CHAIR_FRAME[meta.id]
  if (!frame || frame.w <= 0 || frame.h <= 0) {
    const units = meta.chairUnits > 0 ? meta.chairUnits : meta.spanUnits
    const fpuX = units > 0 ? chairW / units : 1
    const chairLeft = meta.anchorX - units / 2
    return {
      x: -chairW / 2 - chairLeft * fpuX,
      y: -chairD / 2,
      w: meta.vbW * fpuX,
      h: chairD,
    }
  }
  const fpuX = chairW / frame.w
  const fpuY = chairD / frame.h
  return {
    x: -chairW / 2 - frame.x * fpuX,
    y: -chairD / 2 - frame.y * fpuY,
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
