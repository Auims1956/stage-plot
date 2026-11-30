import { useEffect, useRef, useState, type RefObject } from 'react'
import {
  facingRotation,
  pointInRotatedIcon,
  rotateHandle,
  snap,
  stageFrame,
  toLocal,
  toWorld,
} from '../geometry'
import { deskParts, isDesk, playerStand } from '../desks'
import { finishGesture, movePlacements, partnerIds, setRotation } from '../model'
import type { Placement, Plot, SnapMode, Warning } from '../types'
import { wheelZoomFactor, zoomAt } from '../zoom'
import { PlotContent } from './PlotView'

const ALIGN_FEET = 0.35

function standAt(plot: Plot, placement: Placement): { x: number; y: number } | null {
  if (isDesk(placement.instrumentId)) {
    const parts = deskParts(placement, plot.specs)
    return parts ? parts.stand : null
  }
  const stand = playerStand(placement, plot.specs)
  return stand ? { x: stand.x, y: stand.y } : null
}

/** Soft-align a dragged stand with another stand's x or y. */
function alignToStands(
  plot: Plot,
  ids: string[],
  primary: Placement,
  dx: number,
  dy: number,
): { dx: number; dy: number; guides: { x: number | null; y: number | null } } {
  const moving = new Set(ids)
  const here = standAt(plot, { ...primary, x: primary.x + dx, y: primary.y + dy })
  if (!here) return { dx, dy, guides: { x: null, y: null } }
  let bestX: { d: number; x: number } | null = null
  let bestY: { d: number; y: number } | null = null
  for (const other of plot.placements) {
    if (moving.has(other.id)) continue
    const stand = standAt(plot, other)
    if (!stand) continue
    const adx = Math.abs(stand.x - here.x)
    const ady = Math.abs(stand.y - here.y)
    if (adx < ALIGN_FEET && adx > 0.01 && (!bestX || adx < bestX.d)) bestX = { d: adx, x: stand.x }
    if (ady < ALIGN_FEET && ady > 0.01 && (!bestY || ady < bestY.d)) bestY = { d: ady, y: stand.y }
  }
  return {
    dx: bestX ? dx + (bestX.x - here.x) : dx,
    dy: bestY ? dy + (bestY.y - here.y) : dy,
    guides: { x: bestX ? bestX.x : null, y: bestY ? bestY.y : null },
  }
}

export interface View {
  px: number
  panX: number
  panY: number
}

interface DragMove {
  kind: 'move'
  ids: string[]
  startX: number
  startY: number
  origin: Plot
}
interface DragRotate {
  kind: 'rotate'
  id: string
  origin: Plot
}
interface DragPan {
  kind: 'pan'
  x: number
  y: number
  panX: number
  panY: number
  /** A left-click that never moves clears the selection on release. */
  clears: boolean
  moved: boolean
}
interface DragMarquee {
  kind: 'marquee'
  x: number
  y: number
  lx: number
  ly: number
  additive: boolean
}
interface DragLabel {
  kind: 'label'
  id: string
  startX: number
  startY: number
  ox: number
  oy: number
  origin: Plot
}
interface DragRiser {
  kind: 'riser'
  id: string
  startX: number
  startY: number
  origin: Plot
}

interface DragPinch {
  kind: 'pinch'
  startDist: number
  startAngle: number
  startPx: number
  startPanX: number
  startPanY: number
  rotateId: string | null
  baseRotation: number
  origin: Plot
}
type Drag = DragMove | DragRotate | DragPan | DragMarquee | DragLabel | DragRiser | DragPinch

export function StageCanvas({
  svgRef,
  plot,
  view,
  setView,
  selected,
  setSelected,
  showSpacing,
  showLabels,
  warnings,
  snapMode,
  respectSpacing,
  onBegin,
  onLive,
  onCommit,
  spaceDown,
}: {
  svgRef: RefObject<SVGSVGElement | null>
  plot: Plot
  view: View
  setView: (view: View) => void
  selected: string[]
  setSelected: (ids: string[]) => void
  showSpacing: boolean
  showLabels: boolean
  warnings: Warning[]
  snapMode: SnapMode
  respectSpacing: boolean
  onBegin: () => void
  onLive: (plot: Plot) => void
  onCommit: () => void
  spaceDown: boolean
}) {
  const drag = useRef<Drag | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const viewRef = useRef(view)
  viewRef.current = view
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null })
  const [grabbing, setGrabbing] = useState(false)
  const [overIcon, setOverIcon] = useState(false)
  const frame = stageFrame(plot.stage)
  const step = snapMode === 'grid' ? plot.stage.grid || 1 : snapMode === 'foot' ? 1 : snapMode === 'fine' ? 0.5 : 0

  function worldFromEvent(event: { clientX: number; clientY: number }) {
    const rect = svgRef.current!.getBoundingClientRect()
    const current = viewRef.current
    const lx = (event.clientX - rect.left - current.panX) / current.px
    const ly = (event.clientY - rect.top - current.panY) / current.px
    return { ...toWorld(frame, lx, ly), lx, ly }
  }

  function fingerPair() {
    const pts = [...pointers.current.values()]
    if (pts.length < 2) return null
    const [a, b] = pts
    return {
      dist: Math.hypot(b.x - a.x, b.y - a.y),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    }
  }

  function onPointerDown(event: React.PointerEvent<SVGSVGElement>) {
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size >= 2) {
      event.preventDefault()
      const prior = drag.current
      if (prior && prior.kind !== 'pinch' && prior.kind !== 'pan' && prior.kind !== 'marquee') onLive(prior.origin)
      const sample = fingerPair()
      if (!sample) return
      const rotateId = selected.length === 1 ? selected[0] : null
      const player = rotateId ? plot.placements.find((p) => p.id === rotateId) : undefined
      if (rotateId) onBegin()
      drag.current = {
        kind: 'pinch',
        startDist: Math.max(sample.dist, 1),
        startAngle: sample.angle,
        startPx: viewRef.current.px,
        startPanX: viewRef.current.panX,
        startPanY: viewRef.current.panY,
        rotateId,
        baseRotation: player?.rotation ?? 0,
        origin: plot,
      }
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    if (event.button === 1 || (spaceDown && event.button === 0 && !event.shiftKey)) {
      event.preventDefault()
      drag.current = {
        kind: 'pan',
        x: event.clientX,
        y: event.clientY,
        panX: viewRef.current.panX,
        panY: viewRef.current.panY,
        clears: false,
        moved: true,
      }
      setGrabbing(true)
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    const world = worldFromEvent(event)
    if (selected.length === 1) {
      const only = plot.placements.find((p) => p.id === selected[0])
      if (only) {
        const handle = rotateHandle(only, plot.specs)
        if (Math.hypot(handle.x - world.x, handle.y - world.y) < 0.7) {
          onBegin()
          drag.current = { kind: 'rotate', id: only.id, origin: plot }
          event.currentTarget.setPointerCapture(event.pointerId)
          return
        }
      }
    }
    const hit = [...plot.placements].reverse().find((p) => pointInRotatedIcon(world.x, world.y, p, plot.specs))
    if (hit) {
      const toggle = event.shiftKey || event.ctrlKey || event.metaKey
      if (toggle) {
        const next = selected.includes(hit.id) ? selected.filter((id) => id !== hit.id) : [...selected, hit.id]
        setSelected(next)
        return
      }
      const ids = selected.includes(hit.id) ? selected : partnerIds(plot.placements, [hit.id])
      setSelected(ids)
      onBegin()
      drag.current = {
        kind: 'move',
        ids,
        startX: world.x,
        startY: world.y,
        origin: plot,
      }
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    const label = showLabels
      ? [...plot.labels].reverse().find((l) => Math.hypot(l.x - world.x, l.y - world.y) < Math.max(1.4, l.text.length * 0.28))
      : undefined
    if (label) {
      setSelected([label.id])
      onBegin()
      drag.current = { kind: 'label', id: label.id, startX: world.x, startY: world.y, ox: label.x, oy: label.y, origin: plot }
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    const riser = [...plot.stage.risers].reverse().find(
      (r) => world.x >= r.x && world.x <= r.x + r.w && world.y >= r.y && world.y <= r.y + r.d,
    )
    if (riser) {
      setSelected([riser.id])
      onBegin()
      drag.current = { kind: 'riser', id: riser.id, startX: world.x, startY: world.y, origin: plot }
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    if (event.button === 0 && event.shiftKey) {
      drag.current = { kind: 'marquee', x: world.x, y: world.y, lx: world.lx, ly: world.ly, additive: false }
      setMarquee({ x: world.lx, y: world.ly, w: 0, h: 0 })
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    drag.current = {
      kind: 'pan',
      x: event.clientX,
      y: event.clientY,
      panX: viewRef.current.panX,
      panY: viewRef.current.panY,
      clears: true,
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: React.PointerEvent<SVGSVGElement>) {
    if (pointers.current.has(event.pointerId)) {
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    }
    const current = drag.current
    if (current?.kind === 'pinch') {
      const sample = fingerPair()
      const rect = svgRef.current?.getBoundingClientRect()
      if (!sample || !rect || sample.dist < 12) return
      const next = zoomAt(
        { px: current.startPx, panX: current.startPanX, panY: current.startPanY },
        current.startPx * (sample.dist / current.startDist),
        sample.midX - rect.left,
        sample.midY - rect.top,
      )
      viewRef.current = next
      setView(next)
      if (current.rotateId) {
        let deg = ((sample.angle - current.startAngle) * 180) / Math.PI
        if (event.shiftKey) deg = Math.round(deg / 15) * 15
        onLive(setRotation(current.origin, current.rotateId, current.baseRotation + deg, true))
      }
      return
    }
    if (!current) {
      const world = worldFromEvent(event)
      const hit = plot.placements.some((p) => pointInRotatedIcon(world.x, world.y, p, plot.specs))
      setOverIcon(hit)
      return
    }
    if (current.kind === 'pan') {
      const dx = event.clientX - current.x
      const dy = event.clientY - current.y
      if (!current.moved && dx * dx + dy * dy < 16) return
      if (!current.moved) {
        current.moved = true
        setGrabbing(true)
      }
      const next = {
        ...viewRef.current,
        panX: current.panX + dx,
        panY: current.panY + dy,
      }
      viewRef.current = next
      setView(next)
      return
    }
    const world = worldFromEvent(event)
    if (current.kind === 'marquee') {
      const x = Math.min(current.lx, world.lx)
      const y = Math.min(current.ly, world.ly)
      setMarquee({ x, y, w: Math.abs(world.lx - current.lx), h: Math.abs(world.ly - current.ly) })
      return
    }
    if (current.kind === 'move') {
      let dx = world.x - current.startX
      let dy = world.y - current.startY
      const primary = current.origin.placements.find((p) => p.id === current.ids[0])
      if (primary && step > 0 && !event.altKey) {
        dx = snap(primary.x + dx, step) - primary.x
        dy = snap(primary.y + dy, step) - primary.y
      }
      if (primary && !event.altKey) {
        const lined = alignToStands(current.origin, current.ids, primary, dx, dy)
        dx = lined.dx
        dy = lined.dy
        setGuides(lined.guides)
      } else {
        setGuides({ x: null, y: null })
      }
      onLive(movePlacements(current.origin, current.ids, dx, dy))
      return
    }
    if (current.kind === 'rotate') {
      const player = current.origin.placements.find((p) => p.id === current.id)
      if (!player) return
      let rotation = facingRotation(player.x, player.y, world.x, world.y)
      if (event.shiftKey) rotation = Math.round(rotation / 15) * 15
      onLive(setRotation(current.origin, current.id, rotation, true))
      return
    }
    if (current.kind === 'label') {
      const labels = current.origin.labels.map((label) =>
        label.id === current.id
          ? { ...label, x: current.ox + world.x - current.startX, y: current.oy + world.y - current.startY }
          : label,
      )
      onLive({ ...current.origin, labels })
      return
    }
    if (current.kind === 'riser') {
      const risers = current.origin.stage.risers.map((riser) =>
        riser.id === current.id
          ? { ...riser, x: riser.x + world.x - current.startX, y: riser.y + world.y - current.startY }
          : riser,
      )
      onLive({ ...current.origin, stage: { ...current.origin.stage, risers } })
    }
  }

  function onPointerUp(event: React.PointerEvent<SVGSVGElement>) {
    pointers.current.delete(event.pointerId)
    const current = drag.current
    if (current?.kind === 'pinch') {
      if (pointers.current.size >= 2) return
      drag.current = null
      setGrabbing(false)
      if (current.rotateId) onCommit()
      return
    }
    drag.current = null
    setGrabbing(false)
    setMarquee(null)
    setGuides({ x: null, y: null })
    if (!current) return
    if (current.kind === 'marquee') {
      const world = worldFromEvent(event)
      const x0 = Math.min(current.x, world.x)
      const x1 = Math.max(current.x, world.x)
      const y0 = Math.min(current.y, world.y)
      const y1 = Math.max(current.y, world.y)
      const hits = plot.placements
        .filter((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1)
        .map((p) => p.id)
      setSelected(current.additive ? [...new Set([...selected, ...hits])] : hits)
      return
    }
    if (current.kind === 'pan') {
      if (current.clears && !current.moved) setSelected([])
      return
    }
    if (current.kind === 'move') {
      onLive(finishGesture(plot, current.ids, event.altKey ? 0 : step, respectSpacing && !event.altKey, true))
    }
    onCommit()
  }

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (event.deltaY === 0) return
      const rect = svg.getBoundingClientRect()
      const mx = event.clientX - rect.left
      const my = event.clientY - rect.top
      const current = viewRef.current
      const next = zoomAt(current, current.px * wheelZoomFactor(event), mx, my)
      viewRef.current = next
      setView(next)
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [setView])

  return (
    <svg
      ref={svgRef}
      className={`stage-svg${overIcon && !grabbing ? ' over-icon' : ''}${grabbing ? ' panning' : ''}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onMouseDown={(event) => {
        if (event.button === 1) event.preventDefault()
      }}
      onAuxClick={(event) => event.preventDefault()}
    >
      <g transform={`translate(${view.panX} ${view.panY}) scale(${view.px})`}>
        <PlotContent
          plot={plot}
          showSpacing={showSpacing}
          showLabels={showLabels}
          selected={selected}
          warnings={warnings}
        />
        {(guides.x != null || guides.y != null) && (
          <g className="align-guides" pointerEvents="none">
            {guides.x != null && (
              <line
                x1={toLocal(frame, guides.x, 0).x}
                y1={-2}
                x2={toLocal(frame, guides.x, 0).x}
                y2={frame.height + 2}
                stroke="#8d5a32"
                strokeWidth={0.03}
                strokeDasharray="0.15 0.12"
              />
            )}
            {guides.y != null && (
              <line
                x1={-2}
                y1={toLocal(frame, 0, guides.y).y}
                x2={frame.width + 2}
                y2={toLocal(frame, 0, guides.y).y}
                stroke="#8d5a32"
                strokeWidth={0.03}
                strokeDasharray="0.15 0.12"
              />
            )}
          </g>
        )}
        {marquee && (
          <rect
            x={marquee.x}
            y={marquee.y}
            width={marquee.w}
            height={marquee.h}
            fill="rgba(141,90,50,0.08)"
            stroke="#8d5a32"
            strokeWidth={1 / view.px}
          />
        )}
      </g>
    </svg>
  )
}
