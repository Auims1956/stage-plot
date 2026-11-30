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
 * Place the traced drawing so its chair fills `chairW` by `chairD`.
 * The chair in the art is `chairUnits` wide (or the span, for the violin).
 * The full height of the drawing maps onto the chair depth, so feet stay on the
 * chair's front edge. The instrument may stick out past the sides.
 */
export function seatedImageBox(meta: IconMeta, chairW: number, chairD: number): { x: number; y: number; w: number; h: number } {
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
