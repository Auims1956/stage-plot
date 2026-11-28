interface ZoomView {
  px: number
  panX: number
  panY: number
}

/** Pixels per foot at 1×. The wheel, pinch, and toolbar share this scale. */
export const ZOOM_BASE = 16
export const ZOOM_MIN = ZOOM_BASE * 0.25
export const ZOOM_MAX = ZOOM_BASE * 8

export function clampZoom(px: number): number {
  if (!Number.isFinite(px)) return ZOOM_BASE
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, px))
}

/** Change the scale while keeping the stage point under (mx, my) fixed. */
export function zoomAt(view: ZoomView, px: number, mx: number, my: number): ZoomView {
  const next = clampZoom(px)
  const scale = next / view.px
  if (!Number.isFinite(scale) || Math.abs(scale - 1) < 1e-6) return { ...view, px: next }
  return {
    px: next,
    panX: mx - (mx - view.panX) * scale,
    panY: my - (my - view.panY) * scale,
  }
}

/** Smooth factor for one wheel or pinch event. Pinch arrives as ctrl+wheel. */
export function wheelZoomFactor(event: { deltaY: number; deltaMode: number; ctrlKey: boolean }): number {
  let dy = event.deltaY
  if (event.deltaMode === 1) dy *= 16
  else if (event.deltaMode === 2) dy *= 400
  const gain = event.ctrlKey ? 0.012 : 0.0018
  const factor = Math.exp(-dy * gain)
  if (!Number.isFinite(factor)) return 1
  return Math.min(1.4, Math.max(0.7, factor))
}
