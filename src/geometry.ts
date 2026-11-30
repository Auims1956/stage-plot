import { deskMembers, deskParts, isDesk, playerStand } from './desks'
import { chairClearanceFeet, chairDepthFeet, chairWidthFeet, familyOf, rowPitchFeet, sideCenterFeet, standFromChairFrontFeet } from './spacingRules'
import type { InstrumentSpec, Placement, Stage, Warning } from './types'
import { iconBox, iconMeta, resolveIconId } from './icons/library'

export interface Pt {
  x: number
  y: number
}

export function stagePolygon(stage: Stage): Pt[] {
  const back = stage.width
  const front = stage.shape === 'trapezoid' ? stage.frontWidth : stage.width
  const maxW = Math.max(back, front)
  const backLeft = (maxW - back) / 2
  const frontLeft = (maxW - front) / 2
  const depth = stage.depth
  if (stage.shape === 'curved' && stage.curve !== 0) {
    const bulge = Math.max(0, stage.curve)
    return [
      { x: 0, y: depth },
      { x: stage.width, y: depth },
      { x: stage.width, y: 0 },
      { x: stage.width / 2, y: -bulge },
      { x: 0, y: 0 },
    ]
  }
  return [
    { x: backLeft, y: depth },
    { x: backLeft + back, y: depth },
    { x: frontLeft + front, y: 0 },
    { x: frontLeft, y: 0 },
  ]
}

export interface Frame {
  minX: number
  maxX: number
  minY: number
  maxY: number
  width: number
  height: number
}

export function stageFrame(stage: Stage): Frame {
  const poly = stagePolygon(stage)
  const xs = poly.map((p) => p.x)
  const ys = poly.map((p) => p.y)
  const minX = Math.min(...xs, 0)
  const maxX = Math.max(...xs, stage.width)
  const minY = Math.min(...ys, 0)
  const maxY = Math.max(...ys, stage.depth)
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY }
}

export function toLocal(frame: Frame, x: number, y: number): Pt {
  return { x: x - frame.minX, y: frame.maxY - y }
}

export function toWorld(frame: Frame, lx: number, ly: number): Pt {
  return { x: frame.minX + lx, y: frame.maxY - ly }
}

/** 0 = downstage. Positive = clockwise on screen. */
export function facingRotation(px: number, py: number, cx: number, cy: number): number {
  const dx = cx - px
  const dyScreen = py - cy
  if (Math.hypot(dx, dyScreen) < 1e-4) return 0
  return (-Math.atan2(dx, dyScreen) * 180) / Math.PI
}

export function axes(rotationDeg: number): { front: Pt; right: Pt } {
  const t = (rotationDeg * Math.PI) / 180
  return {
    front: { x: -Math.sin(t), y: -Math.cos(t) },
    right: { x: -Math.cos(t), y: Math.sin(t) },
  }
}

export function snap(value: number, step: number): number {
  if (step <= 0) return value
  return Math.round(value / step) * step
}

export function meanAngle(degs: number[]): number {
  if (!degs.length) return 0
  let s = 0
  let c = 0
  for (const d of degs) {
    const r = (d * Math.PI) / 180
    s += Math.sin(r)
    c += Math.cos(r)
  }
  return (Math.atan2(s, c) * 180) / Math.PI
}

export function conductorOf(placements: Placement[]): Placement | undefined {
  return placements.find((p) => p.instrumentId === 'conductor-unit')
}

export function specOf(specs: InstrumentSpec[], id: string): InstrumentSpec {
  const found = specs.find((s) => s.id === id)
  if (!found) {
    return {
      id,
      name: id,
      short: id.toUpperCase(),
      category: 'other',
      width: { min: 3, max: 3, value: 3 },
      depth: { min: 4, max: 4, value: 4 },
      area: { min: 12, max: 12, value: 12 },
      playersPerStand: 1,
      standDistance: 1.7,
      usesStand: false,
      extraRight: 0,
      bellBack: 0,
      bellRight: 0,
      slideFront: 0,
      spaceMode: 'none',
      notes: '',
    }
  }
  return found
}

function dot(ax: number, ay: number, b: Pt): number {
  return ax * b.x + ay * b.y
}

export interface Zone {
  x: number
  y: number
  w: number
  h: number
}

/** Spacing cell in the player's local frame: +x viewer's right, +y downstage. */
export function rowZone(spec: InstrumentSpec): Zone {
  const extra = spec.extraRight
  return {
    x: -spec.width.value / 2 - extra,
    y: -spec.depth.value / 2,
    w: spec.width.value + extra,
    h: spec.depth.value,
  }
}

export function blockZone(placement: Placement, spec: InstrumentSpec): Zone {
  const w = placement.w ?? spec.width.value
  const h = placement.d ?? spec.depth.value
  return { x: -w / 2, y: -h / 2, w, h }
}

export function placedCorners(
  origin: Pt,
  box: { x: number; y: number; w: number; h: number },
  spinDeg: number,
): Pt[] {
  const local = [
    [box.x, box.y],
    [box.x + box.w, box.y],
    [box.x + box.w, box.y + box.h],
    [box.x, box.y + box.h],
  ]
  const t = (spinDeg * Math.PI) / 180
  const cos = Math.cos(t)
  const sin = Math.sin(t)
  return local.map(([lx, ly]) => {
    const screenX = lx * cos - ly * sin
    const screenY = lx * sin + ly * cos
    return { x: origin.x + screenX, y: origin.y - screenY }
  })
}

function drawnMeta(p: Placement) {
  if (p.instrumentId === 'conductor-unit') return iconMeta('conductor')
  return iconMeta(resolveIconId(p.instrumentId, p.figure))
}

/** Rotated quads for the drawing and its stand. Desks contribute both players and the shared stand. */
export function iconParts(p: Placement, specs?: InstrumentSpec[]): Pt[][] {
  if (isDesk(p.instrumentId)) {
    const parts = deskParts(p, specs)
    if (!parts) return [placedCorners(p, { x: -1, y: -1, w: 2, h: 2 }, p.rotation)]
    return [
      ...iconParts({ ...p, instrumentId: parts.player, x: parts.left.x, y: parts.left.y, noStand: true }, specs),
      ...iconParts({ ...p, instrumentId: parts.player, x: parts.right.x, y: parts.right.y, noStand: true }, specs),
      ...iconParts({ ...p, instrumentId: 'music-stand', x: parts.stand.x, y: parts.stand.y, noStand: true }, specs),
    ]
  }
  const meta = drawnMeta(p)
  if (!meta) return [placedCorners(p, { x: -1, y: -1, w: 2, h: 2 }, p.rotation)]
  if (p.instrumentId === 'percussion-area') {
    const w = p.w ?? 18
    const d = p.d ?? 12.5
    return [placedCorners(p, { x: -w / 2, y: -d / 2, w, h: d }, p.rotation)]
  }
  const box = iconBox(meta)
  const body = placedCorners(p, { x: -box.ax, y: -box.ay, w: box.w, h: box.h }, p.rotation + meta.baseRotation)
  const pose = playerStand(p, specs)
  const stand = pose ? iconMeta('music-stand') : undefined
  if (!pose || !stand) return [body]
  const sbox = iconBox(stand)
  const standCorners = placedCorners(
    { x: pose.x, y: pose.y },
    { x: -sbox.ax, y: -sbox.ay, w: sbox.w, h: sbox.h },
    p.rotation + stand.baseRotation,
  )
  return [body, standCorners]
}

/** Chair and music stand only. Bows and bells can cross when the spacing table is tighter than the drawing. */
export function clearanceParts(p: Placement, specs?: InstrumentSpec[]): Pt[][] {
  if (isDesk(p.instrumentId)) {
    const parts = deskParts(p, specs)
    if (!parts) return iconParts(p, specs)
    return [
      ...deskMembers(p, specs).flatMap((member) =>
        clearanceParts({ ...p, instrumentId: parts.player, x: member.x, y: member.y, noStand: true }, specs),
      ),
      ...clearanceParts(
        { ...p, instrumentId: 'music-stand', x: parts.stand.x, y: parts.stand.y, noStand: true },
        specs,
      ),
    ]
  }
  if (p.instrumentId === 'music-stand') return iconParts(p, specs)
  const meta = drawnMeta(p)
  if (!meta) return iconParts(p, specs)
  const chair = placedCorners(p, chairClearanceFeet(p.instrumentId), p.rotation + meta.baseRotation)
  const pose = playerStand(p, specs)
  const stand = pose ? iconMeta('music-stand') : undefined
  if (!pose || !stand) return [chair]
  const sbox = iconBox(stand)
  return [
    chair,
    placedCorners(
      { x: pose.x, y: pose.y },
      { x: -sbox.ax, y: -sbox.ay, w: sbox.w, h: sbox.h },
      p.rotation + stand.baseRotation,
    ),
  ]
}

function partsOverlap(a: Pt[][], b: Pt[][]): boolean {
  for (const pa of a) for (const pb of b) if (drawingsOverlap(pa, pb)) return true
  return false
}

/** World corners of the drawn icon, including the conductor unit and any baked stand. */
export function iconCorners(p: Placement, specs?: InstrumentSpec[]): Pt[] {
  if (isDesk(p.instrumentId)) {
    const parts = deskParts(p, specs)
    if (!parts) return placedCorners(p, { x: -1, y: -1, w: 2, h: 2 }, p.rotation)
    const pts = [
      ...iconCorners({ ...p, instrumentId: parts.player, x: parts.left.x, y: parts.left.y, noStand: true }, specs),
      ...iconCorners({ ...p, instrumentId: parts.player, x: parts.right.x, y: parts.right.y, noStand: true }, specs),
      ...iconCorners({ ...p, instrumentId: 'music-stand', x: parts.stand.x, y: parts.stand.y, noStand: true }, specs),
    ]
    return boundsOf(pts)
  }
  if (p.instrumentId === 'percussion-area') {
    const w = p.w ?? 18
    const d = p.d ?? 12.5
    return placedCorners(p, { x: -w / 2, y: -d / 2, w, h: d }, p.rotation)
  }
  const meta = drawnMeta(p)
  if (!meta) {
    return placedCorners(p, { x: -1, y: -1, w: 2, h: 2 }, p.rotation)
  }
  const box = iconBox(meta)
  const body = placedCorners(p, { x: -box.ax, y: -box.ay, w: box.w, h: box.h }, p.rotation + meta.baseRotation)
  const pose = playerStand(p, specs)
  const stand = pose ? iconMeta('music-stand') : undefined
  if (!pose || !stand) return body
  const sbox = iconBox(stand)
  const standCorners = placedCorners(
    { x: pose.x, y: pose.y },
    { x: -sbox.ax, y: -sbox.ay, w: sbox.w, h: sbox.h },
    p.rotation + stand.baseRotation,
  )
  return boundsOf([...body, ...standCorners])
}

function boundsOf(pts: Pt[]): Pt[] {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const q of pts) {
    minX = Math.min(minX, q.x)
    maxX = Math.max(maxX, q.x)
    minY = Math.min(minY, q.y)
    maxY = Math.max(maxY, q.y)
  }
  return [
    { x: minX, y: minY },
    { x: maxX, y: minY },
    { x: maxX, y: maxY },
    { x: minX, y: maxY },
  ]
}

function skipSpacing(id: string): boolean {
  return (
    id === 'conductor-unit' ||
    id === 'music-stand' ||
    id === 'conductor-stand' ||
    id === 'podium' ||
    id === 'percussion-area'
  )
}

export function warningsFor(placements: Placement[], specs: InstrumentSpec[]): Warning[] {
  const map = new Map<string, { level: 'amber' | 'red'; reason: string }>()
  const bump = (id: string, level: 'amber' | 'red', reason: string) => {
    const prev = map.get(id)
    if (!prev || (prev.level === 'amber' && level === 'red')) map.set(id, { level, reason })
  }
  const players = placements.flatMap((p) =>
    isDesk(p.instrumentId) ? deskMembers(p, specs) : skipSpacing(p.instrumentId) ? [] : [p],
  )
  // Same bodies Fix spacing nudges: a desk is one anchor, not its two chairs.
  // Chair-to-chair distance on an arc is shorter and was the false alarm.
  const bodies = placements.filter((p) => familyOf(p.instrumentId) && !skipSpacing(p.instrumentId))
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i]
    const sa = specOf(specs, a.instrumentId)
    if (sa.spaceMode === 'none') continue
    const A = axes(a.rotation)
    let sideGap = Infinity
    let sideNeed = 0
    let rowBody: Placement | null = null
    let rowGap = Infinity
    for (let j = 0; j < bodies.length; j++) {
      if (i === j) continue
      const b = bodies[j]
      const sb = specOf(specs, b.instrumentId)
      if (a.id === b.id) continue
      if (a.standId && a.standId === b.standId) continue
      const dx = b.x - a.x
      const dy = b.y - a.y
      const lateral = dot(dx, dy, A.right)
      const forward = dot(dx, dy, A.front)
      const absL = Math.abs(lateral)
      const absF = Math.abs(forward)
      if (sa.spaceMode === 'row' && sb.spaceMode === 'row') {
        // A staggered pair (more than about a foot forward as well as sideways)
        // is not a side-by-side desk row. The 7 ft rule is for that straight row.
        const beside = absL >= absF && absF < 1.25
        const inline = absF > absL && absL < sa.width.value * 0.9
        if (beside && absL < sideGap) {
          sideGap = absL
          sideNeed = pairNeed(a, b, 'side') + (lateral > 0 ? sa.extraRight : 0)
        } else if (inline && absF < rowGap) {
          rowBody = b
          rowGap = absF
        }
      }
      if (sa.bellBack > 0) {
        const inBell =
          lateral > 0.15 &&
          lateral < 0.15 + sa.bellRight &&
          forward < -0.15 &&
          forward > -(0.15 + sa.bellBack)
        if (inBell) bump(a.id, 'red', 'Another player is in the horn bell clearance')
      }
      if (sa.slideFront > 0) {
        const inSlide = forward > 0.7 && forward < sa.slideFront && Math.abs(lateral) < 0.9
        if (inSlide) bump(a.id, 'red', 'Someone is standing in the trombone slide path')
      }
      if (sa.spaceMode === 'block' || sb.spaceMode === 'block') {
        if (blocksOverlap(a, sa, b, sb)) {
          bump(a.id, 'red', 'Clearance zones overlap')
        }
      }
    }
    // Only the nearest neighbor on each axis. A farther pair on an arc is a
    // shorter straight line and was a false alarm.
    if (sideGap < sideNeed - 0.05) {
      const level = sideGap < sideNeed * 0.85 ? 'red' : 'amber'
      bump(a.id, level, `Side spacing ${sideGap.toFixed(2)} ft is under the ${sideNeed.toFixed(2)} ft minimum`)
    }
    if (rowBody && rowGap < pairNeed(a, rowBody, 'row') - 0.05) {
      const need = pairNeed(a, rowBody, 'row')
      const level = rowGap < need * 0.85 ? 'red' : 'amber'
      bump(a.id, level, `Row spacing ${rowGap.toFixed(2)} ft is under the ${need.toFixed(2)} ft minimum`)
    }
  }
  const figures = players.map((p) => ({ p, parts: clearanceParts(p, specs) }))
  for (let i = 0; i < figures.length; i++) {
    for (let j = i + 1; j < figures.length; j++) {
      if (figures[i].p.id === figures[j].p.id) continue
      if (!partsOverlap(figures[i].parts, figures[j].parts)) continue
      bump(figures[i].p.id, 'red', 'Chairs or stands overlap')
      bump(figures[j].p.id, 'red', 'Chairs or stands overlap')
    }
  }
  for (const stand of standFootprints(placements, specs)) {
    for (const figure of figures) {
      if (stand.owners.has(figure.p.id)) continue
      if (!partsOverlap([stand.corners], figure.parts)) continue
      bump(figure.p.id, 'red', 'A music stand overlaps this player')
    }
  }
  return [...map.entries()].map(([id, info]) => ({ id, ...info }))
}

function pairNeed(a: Placement, b: Placement, axis: 'side' | 'row'): number {
  const fa = familyOf(a.instrumentId)
  const fb = familyOf(b.instrumentId)
  if (!fa || !fb) return axis === 'side' ? 3.5 : 5
  const base = axis === 'side'
    ? Math.max(sideCenterFeet(fa), sideCenterFeet(fb))
    : Math.max(rowPitchFeet(fa), rowPitchFeet(fb))
  const extra = (p: Placement) => (axis === 'side' && isDesk(p.instrumentId) ? base / 2 : 0)
  return base + extra(a) + extra(b)
}

/** True when two drawings overlap by more than a hair. */
function drawingsOverlap(a: Pt[], b: Pt[]): boolean {
  const pad = 0.2
  const axes = [...edgeNormals(a), ...edgeNormals(b)]
  for (const axis of axes) {
    let a0 = Infinity
    let a1 = -Infinity
    let b0 = Infinity
    let b1 = -Infinity
    for (const p of a) {
      const v = p.x * axis.x + p.y * axis.y
      a0 = Math.min(a0, v)
      a1 = Math.max(a1, v)
    }
    for (const p of b) {
      const v = p.x * axis.x + p.y * axis.y
      b0 = Math.min(b0, v)
      b1 = Math.max(b1, v)
    }
    if (a1 < b0 + pad || b1 < a0 + pad) return false
  }
  return true
}

function standFootprints(
  placements: Placement[],
  specs: InstrumentSpec[],
): { corners: Pt[]; owners: Set<string> }[] {
  const meta = iconMeta('music-stand')
  if (!meta) return []
  const box = iconBox(meta)
  const out: { corners: Pt[]; owners: Set<string> }[] = []
  const push = (x: number, y: number, rotation: number, owners: Set<string>) => {
    out.push({
      owners,
      corners: placedCorners(
        { x, y },
        { x: -box.ax, y: -box.ay, w: box.w, h: box.h },
        rotation + meta.baseRotation,
      ),
    })
  }
  for (const p of placements) {
    const pose = playerStand(p, specs)
    if (pose) push(pose.x, pose.y, pose.rotation, new Set([p.id]))
    const parts = deskParts(p, specs)
    if (parts) push(parts.stand.x, parts.stand.y, parts.rotation, new Set([p.id]))
  }
  return out
}

export function spacingZoneCorners(p: Placement, spec: InstrumentSpec): Pt[] {
  return worldCorners(p, spec)
}

function worldCorners(p: Placement, spec: InstrumentSpec): Pt[] {
  const zone = spec.spaceMode === 'block' ? blockZone(p, spec) : rowZone(spec)
  const local = [
    [zone.x, zone.y],
    [zone.x + zone.w, zone.y],
    [zone.x + zone.w, zone.y + zone.h],
    [zone.x, zone.y + zone.h],
  ]
  const t = (p.rotation * Math.PI) / 180
  const cos = Math.cos(t)
  const sin = Math.sin(t)
  return local.map(([lx, ly]) => {
    const screenX = lx * cos - ly * sin
    const screenY = lx * sin + ly * cos
    return { x: p.x + screenX, y: p.y - screenY }
  })
}

function blocksOverlap(a: Placement, sa: InstrumentSpec, b: Placement, sb: InstrumentSpec): boolean {
  return sat(worldCorners(a, sa), worldCorners(b, sb))
}

function sat(a: Pt[], b: Pt[]): boolean {
  const axes = [...edgeNormals(a), ...edgeNormals(b)]
  for (const axis of axes) {
    let a0 = Infinity
    let a1 = -Infinity
    let b0 = Infinity
    let b1 = -Infinity
    for (const p of a) {
      const v = p.x * axis.x + p.y * axis.y
      a0 = Math.min(a0, v)
      a1 = Math.max(a1, v)
    }
    for (const p of b) {
      const v = p.x * axis.x + p.y * axis.y
      b0 = Math.min(b0, v)
      b1 = Math.max(b1, v)
    }
    if (a1 < b0 - 0.02 || b1 < a0 - 0.02) return false
  }
  return true
}

function edgeNormals(poly: Pt[]): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < poly.length; i++) {
    const n = poly[(i + 1) % poly.length]
    const p = poly[i]
    const dx = n.x - p.x
    const dy = n.y - p.y
    const len = Math.hypot(dx, dy) || 1
    out.push({ x: -dy / len, y: dx / len })
  }
  return out
}

export function rotateHandle(p: Placement, specs?: InstrumentSpec[]): Pt {
  const parts = deskParts(p, specs)
  const baked = playerStand(p, specs)
  if (parts || baked) {
    const stand = iconMeta('music-stand')
    const distance = parts ? parts.distance : baked!.distance
    const ahead = distance + (stand ? iconBox(stand).ay : 0.8) + 0.55
    const origin = parts ? p : { x: p.x, y: p.y }
    const { front } = axes(p.rotation)
    return { x: origin.x + front.x * ahead, y: origin.y + front.y * ahead }
  }
  const meta = drawnMeta(p)
  const box = meta ? iconBox(meta) : null
  const reach = box ? box.h - box.ay + 0.7 : 1.6
  const spin = p.rotation + (meta?.baseRotation ?? 0)
  const t = (spin * Math.PI) / 180
  const screenX = -reach * Math.sin(t)
  const screenY = reach * Math.cos(t)
  return { x: p.x + screenX, y: p.y - screenY }
}

function pointInDrawn(
  px: number,
  py: number,
  origin: { x: number; y: number },
  spinDeg: number,
  box: { ax: number; ay: number; w: number; h: number },
): boolean {
  const t = (spinDeg * Math.PI) / 180
  const dx = px - origin.x
  const dy = py - origin.y
  const screenX = dx
  const screenY = -dy
  const lx = screenX * Math.cos(t) + screenY * Math.sin(t)
  const ly = -screenX * Math.sin(t) + screenY * Math.cos(t)
  return lx >= -box.ax && lx <= box.w - box.ax && ly >= -box.ay && ly <= box.h - box.ay
}

export function pointInRotatedIcon(
  px: number,
  py: number,
  placement: Placement,
  specs?: InstrumentSpec[],
): boolean {
  const parts = deskParts(placement, specs)
  if (parts) {
    const box = chairHitBox(parts.player)
    if (box && (pointInDrawn(px, py, parts.left, placement.rotation, box) || pointInDrawn(px, py, parts.right, placement.rotation, box))) {
      return true
    }
    return inSharedStand(px, py, placement)
  }
  const family = familyOf(resolveIconId(placement.instrumentId, placement.figure))
  if (family) {
    const box = chairHitBox(resolveIconId(placement.instrumentId, placement.figure))
    if (box && pointInDrawn(px, py, placement, placement.rotation, box)) return true
    return inSharedStand(px, py, placement)
  }
  const baked = playerStand(placement, specs)
  const stand = baked ? iconMeta('music-stand') : undefined
  if (baked && stand && pointInDrawn(px, py, baked, placement.rotation + stand.baseRotation, iconBox(stand))) return true
  const meta = drawnMeta(placement)
  if (!meta) {
    const dx = px - placement.x
    const dy = py - placement.y
    return Math.hypot(dx, dy) < 1.2
  }
  return pointInDrawn(px, py, placement, placement.rotation + meta.baseRotation, iconBox(meta))
}

function chairHitBox(id: string): { ax: number; ay: number; w: number; h: number } | null {
  const family = familyOf(id)
  if (!family) return null
  const w = chairWidthFeet(family)
  const d = chairDepthFeet(family)
  return { ax: w / 2, ay: d / 2, w, h: d }
}

function inSharedStand(px: number, py: number, placement: Placement): boolean {
  const player = placement.instrumentId.endsWith('-desk')
    ? placement.instrumentId.replace(/-desk$/, '')
    : resolveIconId(placement.instrumentId, placement.figure)
  const family = familyOf(player)
  if (!family) return false
  const A = axes(placement.rotation)
  const lateral = (px - placement.x) * A.right.x + (py - placement.y) * A.right.y
  const forward = (px - placement.x) * A.front.x + (py - placement.y) * A.front.y
  const near = chairDepthFeet(family) / 2 + standFromChairFrontFeet(family)
  return Math.abs(lateral) <= 676 / 340 / 2 + 0.08 && forward >= near - 0.05 && forward <= near + 1.05
}

export function resolveSpacing(
  placements: Placement[],
  specs: InstrumentSpec[],
  movingIds: string[],
): Placement[] {
  const moving = new Set(movingIds)
  if (movingIds.length === 0 || movingIds.length > 6) return placements
  const primary = placements.find((p) => p.id === movingIds[0])
  if (!primary || skipSpacing(primary.instrumentId)) return placements
  let dx = 0
  let dy = 0
  const spec = specOf(specs, primary.instrumentId)
  if (spec.spaceMode !== 'row') return placements
  const A = axes(primary.rotation)
  for (const other of placements) {
    if (moving.has(other.id) || skipSpacing(other.instrumentId)) continue
    if (primary.standId && primary.standId === other.standId) continue
    const ox = other.x - primary.x
    const oy = other.y - primary.y
    const lateral = dot(ox, oy, A.right)
    const forward = dot(ox, oy, A.front)
    const absL = Math.abs(lateral)
    const absF = Math.abs(forward)
    const otherSpec = specOf(specs, other.instrumentId)
    const sideBase = Math.max(spec.width.value, otherSpec.width.value)
    const sideTarget =
      sideBase +
      (isDesk(primary.instrumentId) ? sideBase / 2 : 0) +
      (isDesk(other.instrumentId) ? sideBase / 2 : 0)
    if (absF < spec.depth.value * 0.62 && absL < sideTarget + spec.extraRight + 1) {
      let target = sideTarget
      if (lateral > 0) target += spec.extraRight
      const minNeed = sideTarget + (lateral > 0 ? spec.extraRight : 0)
      if (absL < minNeed && absL > 0.2) {
        const sign = lateral === 0 ? 1 : Math.sign(lateral)
        const push = (minNeed - absL) * sign
        dx -= A.right.x * push
        dy -= A.right.y * push
      } else if (Math.abs(absL - target) < 0.45 && absL > 0.2) {
        const sign = Math.sign(lateral)
        const push = (target - absL) * sign
        dx -= A.right.x * push
        dy -= A.right.y * push
      }
    }
    if (absL < spec.width.value * 0.7 && absF < spec.depth.max + 0.8 && absF > 0.2) {
      const target = spec.depth.value
      const minNeed = spec.depth.min
      if (absF < minNeed) {
        const sign = Math.sign(forward)
        const push = (minNeed - absF) * sign
        dx -= A.front.x * push
        dy -= A.front.y * push
      } else if (Math.abs(absF - target) < 0.45) {
        const sign = Math.sign(forward)
        const push = (target - absF) * sign
        dx -= A.front.x * push
        dy -= A.front.y * push
      }
    }
  }
  if (Math.hypot(dx, dy) < 0.05 || Math.hypot(dx, dy) > 3) return placements
  return placements.map((p) => (moving.has(p.id) ? { ...p, x: p.x + dx, y: p.y + dy } : p))
}
