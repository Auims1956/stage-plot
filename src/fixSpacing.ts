import { deskMembers, deskPlayer, isDesk } from './desks'
import { clearanceParts, iconParts, spacingZoneCorners, specOf } from './geometry'
import { familyOf, rowPitchFeet, sideCenterFeet, type SpacingFamily } from './spacingRules'
import type { Placement, Plot } from './types'

/**
 * Snap every movable section onto Alan's universal spacing.
 * Order, facing, and the front of each section stay. Rotations are not touched.
 * Conductor, piano, harp, timpani, percussion, and anything without a default stay put.
 */

const CLUSTER_FEET = 24
const ROW_BAND_FEET = 3.4
const REJOIN_FEET = 4.2

interface Pt {
  x: number
  y: number
}

interface Seat {
  placement: Placement
  family: SpacingFamily
  x: number
  y: number
  lateral: number
  forward: number
  residual: number
  radius: number
}

export function fixSpacing(plot: Plot, selectedIds: string[]): { plot: Plot; movedIds: string[] } {
  const chosen = new Set(selectedIds)
  const limited = chosen.size > 0
  const placements = plot.placements.map((p) => ({ ...p }))
  const byId = new Map(placements.map((p) => [p.id, p]))
  const movable = placements.filter((p) => canSnap(p, limited, chosen))
  const groups = cluster(movable)

  const sectionIds: string[][] = []
  for (const group of groups) {
    const frame = facingFrame(group)
    const seats = group.map((placement) => seatOf(placement, frame))
    const pitch = rowPitchOf(seats)
    const arc = arcLayout(seats, frame)
    const rows = arc ? rowsByRadius(seats) : rowsByResidual(seats)
    if (arc) placeOnArc(rows, arc.center, pitch)
    else placeOnLines(rows, frame, pitch)
    for (const seat of seats) {
      const placement = byId.get(seat.placement.id)
      if (!placement) continue
      placement.x = seat.x
      placement.y = seat.y
    }
    sectionIds.push(seats.map((seat) => seat.placement.id))
  }

  separateSections(placements, sectionIds, plot)

  const movedIds = placements
    .filter((p) => {
      const before = plot.placements.find((q) => q.id === p.id)
      return !!before && Math.hypot(p.x - before.x, p.y - before.y) > 0.02
    })
    .map((p) => p.id)
  return { plot: { ...plot, placements }, movedIds }
}

function canSnap(p: Placement, limited: boolean, chosen: Set<string>): boolean {
  if (limited && !chosen.has(p.id)) return false
  if (isFixed(p)) return false
  return familyOf(deskPlayer(p.instrumentId) ?? p.instrumentId) != null
}

function isFixed(p: Placement): boolean {
  if (p.instrumentId === 'conductor-unit' || p.instrumentId === 'piano' || p.instrumentId === 'harp' || p.instrumentId === 'music-stand') {
    return true
  }
  return familyOf(deskPlayer(p.instrumentId) ?? p.instrumentId) == null
}

function cluster(placements: Placement[]): Placement[][] {
  const keys = new Map<string, Placement[]>()
  for (const placement of placements) {
    const family = familyOf(deskPlayer(placement.instrumentId) ?? placement.instrumentId)
    if (!family) continue
    const section = placement.section.trim() || placement.instrumentId
    const key = `${family}|${section}`
    const list = keys.get(key)
    if (list) list.push(placement)
    else keys.set(key, [placement])
  }
  const out: Placement[][] = []
  for (const group of keys.values()) out.push(...islands(group))
  return out
}

/** Same section, joined when any two are within a generous distance. No short reach cutoff. */
function islands(group: Placement[]): Placement[][] {
  const parent = group.map((_, index) => index)
  const find = (index: number): number => {
    let cursor = index
    while (parent[cursor] !== cursor) {
      parent[cursor] = parent[parent[cursor]]
      cursor = parent[cursor]
    }
    return cursor
  }
  for (let i = 0; i < group.length; i++) {
    for (let j = i + 1; j < group.length; j++) {
      const dist = Math.hypot(group[i].x - group[j].x, group[i].y - group[j].y)
      if (dist > CLUSTER_FEET) continue
      const a = find(i)
      const b = find(j)
      if (a !== b) parent[a] = b
    }
  }
  const buckets = new Map<number, Placement[]>()
  group.forEach((placement, index) => {
    const root = find(index)
    const list = buckets.get(root)
    if (list) list.push(placement)
    else buckets.set(root, [placement])
  })
  return [...buckets.values()]
}

function facingFrame(group: Placement[]): { front: Pt; right: Pt } {
  let x = 0
  let y = 0
  for (const placement of group) {
    const t = (placement.rotation * Math.PI) / 180
    x += -Math.sin(t)
    y += -Math.cos(t)
  }
  const len = Math.hypot(x, y) || 1
  const front = { x: x / len, y: y / len }
  return { front, right: { x: front.y, y: -front.x } }
}

function seatOf(placement: Placement, frame: { front: Pt; right: Pt }): Seat {
  const family = familyOf(deskPlayer(placement.instrumentId) ?? placement.instrumentId) ?? 'strings'
  return {
    placement,
    family,
    x: placement.x,
    y: placement.y,
    lateral: placement.x * frame.right.x + placement.y * frame.right.y,
    forward: placement.x * frame.front.x + placement.y * frame.front.y,
    residual: 0,
    radius: 0,
  }
}

function rowPitchOf(seats: Seat[]): number {
  return Math.max(...seats.map((seat) => rowPitchFeet(seat.family)))
}

function rowsByResidual(seats: Seat[]): Seat[][] {
  const fit = regress(seats)
  for (const seat of seats) seat.residual = seat.forward - (fit.m * seat.lateral + fit.b)
  const sorted = [...seats].sort((a, b) => b.residual - a.residual || a.lateral - b.lateral)
  return rejoinSingles(bands(sorted, (seat) => seat.residual), (seat) => seat.residual)
}

function rowsByRadius(seats: Seat[]): Seat[][] {
  const sorted = [...seats].sort((a, b) => a.radius - b.radius || a.lateral - b.lateral)
  return rejoinSingles(bands(sorted, (seat) => -seat.radius), (seat) => -seat.radius)
}

function bands(sorted: Seat[], depth: (seat: Seat) => number): Seat[][] {
  const rows: Seat[][] = []
  let current: Seat[] = []
  for (const seat of sorted) {
    if (!current.length || depth(current[0]) - depth(seat) <= ROW_BAND_FEET) current.push(seat)
    else {
      rows.push(current)
      current = [seat]
    }
  }
  if (current.length) rows.push(current)
  return rows
}

function rejoinSingles(rows: Seat[][], depth: (seat: Seat) => number): Seat[][] {
  const groups = rows.filter((row) => row.length > 1)
  if (!groups.length) return rows
  const kept: Seat[][] = []
  for (const row of rows) {
    if (row.length > 1) {
      kept.push(row)
      continue
    }
    const here = depth(row[0])
    let best: Seat[] | null = null
    let bestDist = Infinity
    for (const other of groups) {
      const dist = Math.abs(avg(other.map(depth)) - here)
      if (dist < bestDist) {
        bestDist = dist
        best = other
      }
    }
    if (best && bestDist <= REJOIN_FEET) best.push(row[0])
    else kept.push(row)
  }
  return kept
}

function regress(seats: Seat[]): { m: number; b: number } {
  const n = seats.length
  let sx = 0
  let sy = 0
  let sxx = 0
  let sxy = 0
  for (const seat of seats) {
    sx += seat.lateral
    sy += seat.forward
    sxx += seat.lateral * seat.lateral
    sxy += seat.lateral * seat.forward
  }
  const denom = n * sxx - sx * sx
  if (Math.abs(denom) < 1e-6) return { m: 0, b: n ? sy / n : 0 }
  const m = (n * sxy - sx * sy) / denom
  return { m, b: (sy - m * sx) / n }
}

function arcLayout(seats: Seat[], frame: { front: Pt }): { center: Pt } | null {
  if (seats.length < 4) return null
  const circle = fitCircle(seats)
  if (!circle) return null
  if (circle.r < 12 || circle.r > 90) return null
  const centroid = meanPoint(seats)
  const toward = { x: circle.cx - centroid.x, y: circle.cy - centroid.y }
  if (toward.x * frame.front.x + toward.y * frame.front.y <= 0) return null
  for (const seat of seats) seat.radius = Math.hypot(seat.x - circle.cx, seat.y - circle.cy)
  const front = bands([...seats].sort((a, b) => a.radius - b.radius), (seat) => -seat.radius)[0] ?? []
  if (front.length < 3) return null
  const meanR = avg(front.map((seat) => seat.radius))
  const error = avg(front.map((seat) => Math.abs(seat.radius - meanR)))
  if (error > 1.25) return null
  const span = chordOf(front)
  const sagitta = meanR - Math.sqrt(Math.max(0, meanR * meanR - (span / 2) * (span / 2)))
  if (!(sagitta >= 1.25)) return null
  return { center: { x: circle.cx, y: circle.cy } }
}

function chordOf(seats: Seat[]): number {
  let best = 0
  for (const a of seats) {
    for (const b of seats) best = Math.max(best, Math.hypot(a.x - b.x, a.y - b.y))
  }
  return best
}

function fitCircle(seats: Seat[]): { cx: number; cy: number; r: number } | null {
  let sxx = 0
  let syy = 0
  let sxy = 0
  let sxz = 0
  let syz = 0
  let sx = 0
  let sy = 0
  let sz = 0
  for (const seat of seats) {
    const z = seat.x * seat.x + seat.y * seat.y
    sx += seat.x
    sy += seat.y
    sz += z
    sxx += seat.x * seat.x
    syy += seat.y * seat.y
    sxy += seat.x * seat.y
    sxz += seat.x * z
    syz += seat.y * z
  }
  const n = seats.length
  const solved = solve3(
    [2 * sxx, 2 * sxy, sx, sxz],
    [2 * sxy, 2 * syy, sy, syz],
    [2 * sx, 2 * sy, n, sz],
  )
  if (!solved) return null
  const [cx, cy, c] = solved
  const r2 = c + cx * cx + cy * cy
  if (!(r2 > 0)) return null
  return { cx, cy, r: Math.sqrt(r2) }
}

function solve3(r1: number[], r2: number[], r3: number[]): [number, number, number] | null {
  const det = (a: number[], b: number[], c: number[]) =>
    a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])
  const d = det(r1, r2, r3)
  if (Math.abs(d) < 1e-6) return null
  const dx = det([r1[3], r1[1], r1[2]], [r2[3], r2[1], r2[2]], [r3[3], r3[1], r3[2]])
  const dy = det([r1[0], r1[3], r1[2]], [r2[0], r2[3], r2[2]], [r3[0], r3[3], r3[2]])
  const dc = det([r1[0], r1[1], r1[3]], [r2[0], r2[1], r2[3]], [r3[0], r3[1], r3[3]])
  return [dx / d, dy / d, dc / d]
}

/** Perpendicular to facing, unless the row itself runs at a clear angle. */
function lineDirection(row: Seat[], frame: { front: Pt; right: Pt }): Pt {
  const ordered = [...row].sort((a, b) => a.lateral - b.lateral)
  const a = ordered[0]
  const b = ordered[ordered.length - 1]
  if (!a || !b || a === b) return frame.right
  let dx = b.x - a.x
  let dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len < 1) return frame.right
  dx /= len
  dy /= len
  const align = dx * frame.right.x + dy * frame.right.y
  if (align < 0) {
    dx = -dx
    dy = -dy
  }
  if (Math.abs(align) >= Math.cos((12 * Math.PI) / 180)) return frame.right
  return { x: dx, y: dy }
}

function placeOnLines(rows: Seat[][], frame: { front: Pt; right: Pt }, pitch: number): void {
  const along = lineDirection(rows[0] ?? [], frame)
  const ordered = rows.map((row) => [...row].sort((a, b) => a.lateral - b.lateral))
  const front = ordered[0]
  const frontForward = avg(front.map((seat) => seat.forward))
  for (let index = 0; index < ordered.length; index++) {
    const row = ordered[index]
    const center = meanPoint(row)
    const offsets = centered(gapsOf(row))
    const targetForward = frontForward - index * pitch
    const shift = targetForward - avg(row.map((seat) => seat.forward))
    row.forEach((seat, i) => {
      seat.x = center.x + along.x * offsets[i] + frame.front.x * shift
      seat.y = center.y + along.y * offsets[i] + frame.front.y * shift
    })
  }
}

function placeOnArc(rows: Seat[][], center: Pt, pitch: number): void {
  const ordered = rows.map((row) => [...row].sort((a, b) => a.lateral - b.lateral))
  const frontR = avg(ordered[0].map((seat) => Math.hypot(seat.x - center.x, seat.y - center.y)))
  const before = meanPoint(ordered[0])
  for (let index = 0; index < ordered.length; index++) {
    const row = ordered[index]
    const radius = frontR + index * pitch
    const angles = row.map((seat) => Math.atan2(seat.x - center.x, seat.y - center.y))
    const unwrapped = unwrap(angles)
    const sign = unwrapped[unwrapped.length - 1] - unwrapped[0] >= 0 ? 1 : -1
    const mean = avg(unwrapped)
    const steps = angleSteps(gapsOf(row), radius)
    const raw = [0]
    for (const step of steps) raw.push(raw[raw.length - 1] + sign * step)
    const shift = mean - avg(raw)
    row.forEach((seat, i) => {
      const angle = raw[i] + shift
      seat.x = center.x + radius * Math.sin(angle)
      seat.y = center.y + radius * Math.cos(angle)
    })
  }
  const after = meanPoint(ordered[0])
  const dx = before.x - after.x
  const dy = before.y - after.y
  for (const row of ordered) {
    for (const seat of row) {
      seat.x += dx
      seat.y += dy
    }
  }
}

function gapsOf(row: Seat[]): number[] {
  const gaps: number[] = []
  for (let i = 0; i < row.length - 1; i++) gaps.push(anchorGap(row[i], row[i + 1]))
  return gaps
}

function anchorGap(a: Seat, b: Seat): number {
  const side = Math.max(sideCenterFeet(a.family), sideCenterFeet(b.family))
  return halfSpan(a) + side + halfSpan(b)
}

function halfSpan(seat: Seat): number {
  if (!isDesk(seat.placement.instrumentId)) return 0
  return sideCenterFeet(seat.family) / 2
}

function angleSteps(gaps: number[], radius: number): number[] {
  return gaps.map((gap) => 2 * Math.asin(Math.min(1, gap / (2 * radius))))
}

function centered(gaps: number[]): number[] {
  const pos = [0]
  for (const gap of gaps) pos.push(pos[pos.length - 1] + gap)
  const mid = avg(pos)
  return pos.map((value) => value - mid)
}

function unwrap(angles: number[]): number[] {
  const out = [angles[0] ?? 0]
  for (let i = 1; i < angles.length; i++) {
    let next = angles[i]
    while (next - out[i - 1] > Math.PI) next -= Math.PI * 2
    while (out[i - 1] - next > Math.PI) next += Math.PI * 2
    out.push(next)
  }
  return out
}

function separateSections(placements: Placement[], sectionIds: string[][], plot: Plot): void {
  const byId = new Map(placements.map((p) => [p.id, p]))
  const snapped = new Set(sectionIds.flat())
  const obstacles = placements.filter((p) => !snapped.has(p.id))
  const order = [...sectionIds].sort((a, b) => forwardOf(b, byId) - forwardOf(a, byId))
  const settled: string[][] = []
  for (const ids of order) {
    for (let pass = 0; pass < 14; pass++) {
      const moving = sectionPolys(ids, byId, plot)
      const fixedPolys = [
        ...obstacles.flatMap((p) => obstaclePolys(p, plot)),
        ...settled.flatMap((other) => sectionPolys(other, byId, plot)),
      ]
      const push = worstPush(moving, fixedPolys)
      if (!push) break
      const len = Math.hypot(push.x, push.y) || 1
      const pad = 0.25
      const dx = push.x + (push.x / len) * pad
      const dy = push.y + (push.y / len) * pad
      if (Math.hypot(dx, dy) > 40) break
      for (const id of ids) {
        const placement = byId.get(id)
        if (!placement) continue
        placement.x += dx
        placement.y += dy
      }
    }
    settled.push(ids)
  }
}

function forwardOf(ids: string[], byId: Map<string, Placement>): number {
  const frame = facingFrame(ids.map((id) => byId.get(id)!).filter(Boolean))
  let sum = 0
  for (const id of ids) {
    const placement = byId.get(id)
    if (!placement) continue
    sum += placement.x * frame.front.x + placement.y * frame.front.y
  }
  return sum / (ids.length || 1)
}

function sectionPolys(ids: string[], byId: Map<string, Placement>, plot: Plot): Pt[][] {
  const out: Pt[][] = []
  for (const id of ids) {
    const placement = byId.get(id)
    if (!placement) continue
    const members = isDesk(placement.instrumentId) ? deskMembers(placement, plot.specs) : [placement]
    for (const member of members) out.push(spacingZoneCorners(member, specOf(plot.specs, member.instrumentId)))
    out.push(...clearanceParts(placement, plot.specs))
  }
  return out
}

function obstaclePolys(placement: Placement, plot: Plot): Pt[][] {
  return [spacingZoneCorners(placement, specOf(plot.specs, placement.instrumentId)), ...iconParts(placement, plot.specs)]
}

function worstPush(moving: Pt[][], fixedPolys: Pt[][]): Pt | null {
  let best = 0
  let push: Pt | null = null
  for (const a of moving) {
    if (a.length < 3) continue
    for (const b of fixedPolys) {
      if (b.length < 3) continue
      const mtv = sat(a, b)
      if (!mtv) continue
      const len = Math.hypot(mtv.x, mtv.y)
      if (len > best) {
        best = len
        push = mtv
      }
    }
  }
  return push
}

function sat(a: Pt[], b: Pt[]): Pt | null {
  let min = Infinity
  let mx = 0
  let my = 0
  for (const axis of [...normals(a), ...normals(b)]) {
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
    const overlap = Math.min(a1, b1) - Math.max(a0, b0)
    if (overlap <= 0.02) return null
    if (overlap < min) {
      min = overlap
      const dir = (a0 + a1) / 2 < (b0 + b1) / 2 ? -1 : 1
      mx = axis.x * dir * overlap
      my = axis.y * dir * overlap
    }
  }
  return { x: mx, y: my }
}

function normals(poly: Pt[]): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const len = Math.hypot(dx, dy) || 1
    out.push({ x: -dy / len, y: dx / len })
  }
  return out
}

function meanPoint(seats: { x: number; y: number }[]): Pt {
  return { x: avg(seats.map((seat) => seat.x)), y: avg(seats.map((seat) => seat.y)) }
}

function avg(values: number[]): number {
  if (!values.length) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}
