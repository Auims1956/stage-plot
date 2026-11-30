import { deskMembers, isDesk } from './desks'
import {
  axes,
  blockZone,
  clearanceParts,
  iconParts,
  placedCorners,
  specOf,
} from './geometry'
import type { InstrumentSpec, Placement, Plot } from './types'

/**
 * Nudge the layout that is already on the page.
 * Neighbors that are too close move apart, neighbors that are too far move together,
 * and anyone inside the spacing range stays put. Rotations are not touched.
 */
export function fixSpacing(plot: Plot, selectedIds: string[]): { plot: Plot; movedIds: string[] } {
  const chosen = new Set(selectedIds)
  const limited = chosen.size > 0
  const specs = plot.specs
  let placements = plot.placements.map((p) => ({ ...p }))
  const initial = placements.flatMap((p) => seatsOf(p, specs, limited, chosen))
  const links: { aId: string; aSeat: number; bId: string; bSeat: number; axis: 'side' | 'row' }[] = []
  const seen = new Set<string>()
  for (const a of initial) {
    if (!a.spaces) continue
    for (const hit of nearest(a, initial)) {
      if (hit.axis === 'row' && hit.sign < 0) continue
      const key = pairKey(a, hit.body, hit.axis)
      if (seen.has(key)) continue
      seen.add(key)
      links.push({ aId: a.id, aSeat: a.seat, bId: hit.body.id, bSeat: hit.body.seat, axis: hit.axis })
    }
  }

  for (let iter = 0; iter < 72; iter++) {
    const bodies = placements.flatMap((p) => seatsOf(p, specs, limited, chosen))
    const byKey = new Map(bodies.map((body) => [`${body.id}:${body.seat}`, body]))
    const seatDelta = new Map<string, { x: number; y: number }>()
    const addSeat = (body: Seat, dx: number, dy: number) => {
      if (!body.movable || (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6)) return
      const key = `${body.id}:${body.seat}`
      const cur = seatDelta.get(key) ?? { x: 0, y: 0 }
      cur.x += dx
      cur.y += dy
      seatDelta.set(key, cur)
    }
    for (const link of links) {
      const a = byKey.get(`${link.aId}:${link.aSeat}`)
      const b = byKey.get(`${link.bId}:${link.bSeat}`)
      if (!a || !b) continue
      const A = axes(a.rotation)
      const toward = link.axis === 'side' ? A.right : A.front
      const signed = (b.x - a.x) * toward.x + (b.y - a.y) * toward.y
      const sign = Math.sign(signed) || 1
      const gap = Math.abs(signed)
      const range = link.axis === 'side' ? sideRange(a, b, sign) : { min: a.spec.depth.min, max: a.spec.depth.max }
      const reach = range.max + 3.5
      let shift = 0
      if (gap < range.min - 0.03) shift = gap - range.min
      else if (gap > range.max + 0.03 && gap <= reach) shift = gap - range.max
      const slack = clearance(placements, a.id, b.id, specs)
      if (shift > 0 || slack < 0.12) shift = Math.min(shift, slack - 0.12)
      if (Math.abs(shift) < 0.02) continue
      const ax = toward.x * sign
      const ay = toward.y * sign
      const hit: Hit = { body: b, axis: link.axis, sign, gap }
      const aShare = share(a, b, hit)
      const bShare = 1 - aShare
      addSeat(a, ax * shift * aShare, ay * shift * aShare)
      addSeat(b, -ax * shift * bShare, -ay * shift * bShare)
    }
    for (const a of bodies) {
      if (!a.spaces) continue
      for (const b of bodies) {
        if (a.id === b.id) continue
        pushOutOfBell(a, b, addSeat)
        pushOutOfSlide(a, b, addSeat)
      }
    }
    let step = commit(placements, seatDelta)
    seatDelta.clear()
    const linked = new Set(links.map((link) => (link.aId < link.bId ? `${link.aId}|${link.bId}` : `${link.bId}|${link.aId}`)))
    separateDrawings(placements, bodies, specs, addSeat, linked)
    step = Math.max(step, commit(placements, seatDelta))
    if (step < 0.02) break
  }

  const movedIds = placements
    .filter((p) => {
      const before = plot.placements.find((q) => q.id === p.id)
      return !!before && Math.hypot(p.x - before.x, p.y - before.y) > 0.05
    })
    .map((p) => p.id)
  return { plot: { ...plot, placements }, movedIds }
}

interface Seat {
  id: string
  seat: number
  instrumentId: string
  x: number
  y: number
  rotation: number
  movable: boolean
  spaces: boolean
  spec: InstrumentSpec
}

function frozenObstacle(p: Placement, specs: InstrumentSpec[]): boolean {
  return fixedObstacle(p.instrumentId, specOf(specs, p.instrumentId)) || p.instrumentId === 'conductor-unit'
}

function fixedObstacle(id: string, spec: InstrumentSpec): boolean {
  if (id === 'conductor-unit' || id === 'piano' || id === 'harp' || id === 'music-stand') return true
  return spec.category === 'percussion' || spec.spaceMode === 'block'
}

function seatsOf(p: Placement, specs: InstrumentSpec[], limited: boolean, chosen: Set<string>): Seat[] {
  const spec = specOf(specs, p.instrumentId)
  const allowed = !limited || chosen.has(p.id)
  if (isDesk(p.instrumentId)) {
    return deskMembers(p, specs).map((member, seat) => ({
      id: p.id,
      seat,
      instrumentId: member.instrumentId,
      x: member.x,
      y: member.y,
      rotation: p.rotation,
      movable: allowed,
      spaces: true,
      spec: specOf(specs, member.instrumentId),
    }))
  }
  const obstacle = fixedObstacle(p.instrumentId, spec)
  if (spec.spaceMode !== 'row' || obstacle) return []
  return [
    {
      id: p.id,
      seat: 0,
      instrumentId: p.instrumentId,
      x: p.x,
      y: p.y,
      rotation: p.rotation,
      movable: allowed,
      spaces: true,
      spec,
    },
  ]
}

interface Hit {
  body: Seat
  axis: 'side' | 'row'
  sign: number
  gap: number
}

function nearest(a: Seat, bodies: Seat[]): Hit[] {
  let left: Hit | null = null
  let right: Hit | null = null
  let front: Hit | null = null
  let back: Hit | null = null
  const A = axes(a.rotation)
  const sideReach = a.spec.width.max + a.spec.extraRight + 3.5
  const rowReach = a.spec.depth.max + 3.5
  for (const b of bodies) {
    if ((b.id === a.id && b.seat === a.seat) || !b.spaces) continue
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lateral = dx * A.right.x + dy * A.right.y
    const forward = dx * A.front.x + dy * A.front.y
    const absL = Math.abs(lateral)
    const absF = Math.abs(forward)
    if (absL < 0.12 && absF < 0.12) continue
    const beside = absL >= absF * 0.85 && absF <= 2.6 && absL <= sideReach
    const inline = absF > absL * 1.25 && absL <= 2.6 && absF <= rowReach
    if (beside) {
      const hit: Hit = { body: b, axis: 'side', sign: Math.sign(lateral) || 1, gap: absL }
      if (lateral < 0 && (!left || hit.gap < left.gap)) left = hit
      if (lateral > 0 && (!right || hit.gap < right.gap)) right = hit
    } else if (inline) {
      const hit: Hit = { body: b, axis: 'row', sign: Math.sign(forward) || 1, gap: absF }
      if (forward > 0 && (!front || hit.gap < front.gap)) front = hit
      if (forward < 0 && (!back || hit.gap < back.gap)) back = hit
    }
  }
  // A desk partner is closer than the next desk, and blocks that side. The partner gap stays in the desk.
  return [left, right, front, back].filter((hit): hit is Hit => !!hit && hit.body.id !== a.id)
}

function pairKey(a: Seat, b: Seat, axis: Hit['axis']): string {
  const ak = `${a.id}:${a.seat}`
  const bk = `${b.id}:${b.seat}`
  return ak < bk ? `${ak}|${bk}|${axis}` : `${bk}|${ak}|${axis}`
}

function sideRange(a: Seat, b: Seat, sign: number): { min: number; max: number } {
  const extraA = sign > 0 ? a.spec.extraRight : 0
  const B = axes(b.rotation)
  const lateralOnB = (a.x - b.x) * B.right.x + (a.y - b.y) * B.right.y
  const extraB = lateralOnB > 0 ? b.spec.extraRight : 0
  const min = Math.max(a.spec.width.min + extraA, b.spec.width.min + extraB)
  const narrower = Math.min(a.spec.width.max + extraA, b.spec.width.max + extraB)
  return { min, max: Math.max(min, narrower) }
}

/** The player behind the pair moves. If that player is fixed, the one in front moves instead. */
function share(a: Seat, b: Seat, hit: Hit): number {
  if (hit.axis === 'row') return a.movable ? 1 : 0
  if (!a.movable) return 0
  if (!b.movable) return 1
  return 0.5
}

function pushOutOfBell(owner: Seat, other: Seat, addSeat: (body: Seat, dx: number, dy: number) => void) {
  if (owner.spec.bellBack <= 0 || owner.id === other.id) return
  const A = axes(owner.rotation)
  const lateral = (other.x - owner.x) * A.right.x + (other.y - owner.y) * A.right.y
  const forward = (other.x - owner.x) * A.front.x + (other.y - owner.y) * A.front.y
  const x0 = 0.15
  const x1 = 0.15 + owner.spec.bellRight
  const y0 = -(0.15 + owner.spec.bellBack)
  const y1 = -0.15
  if (lateral <= x0 || lateral >= x1 || forward <= y0 || forward >= y1) return
  const exits = [
    { dist: lateral - x0, x: -A.right.x, y: -A.right.y },
    { dist: x1 - lateral, x: A.right.x, y: A.right.y },
    { dist: forward - y0, x: A.front.x, y: A.front.y },
    { dist: y1 - forward, x: -A.front.x, y: -A.front.y },
  ].sort((p, q) => p.dist - q.dist)[0]
  const pad = exits.dist + 0.15
  if (other.movable) addSeat(other, exits.x * pad, exits.y * pad)
  else if (owner.movable) addSeat(owner, -exits.x * pad, -exits.y * pad)
}

function pushOutOfSlide(owner: Seat, other: Seat, addSeat: (body: Seat, dx: number, dy: number) => void) {
  if (owner.spec.slideFront <= 0 || owner.id === other.id) return
  const A = axes(owner.rotation)
  const lateral = (other.x - owner.x) * A.right.x + (other.y - owner.y) * A.right.y
  const forward = (other.x - owner.x) * A.front.x + (other.y - owner.y) * A.front.y
  if (forward <= 0.7 || forward >= owner.spec.slideFront || Math.abs(lateral) >= 0.9) return
  const exits = [
    { dist: 0.9 - lateral, x: A.right.x, y: A.right.y },
    { dist: lateral + 0.9, x: -A.right.x, y: -A.right.y },
    { dist: owner.spec.slideFront - forward, x: A.front.x, y: A.front.y },
    { dist: forward - 0.7, x: -A.front.x, y: -A.front.y },
  ].sort((p, q) => p.dist - q.dist)[0]
  const pad = exits.dist + 0.12
  if (other.movable) addSeat(other, exits.x * pad, exits.y * pad)
  else if (owner.movable) addSeat(owner, -exits.x * pad, -exits.y * pad)
}

function separateDrawings(
  placements: Placement[],
  bodies: Seat[],
  specs: InstrumentSpec[],
  addSeat: (body: Seat, dx: number, dy: number) => void,
  linked: Set<string>,
) {
  const movable = new Set(bodies.filter((b) => b.movable).map((b) => b.id))
  const seatFor = new Map<string, Seat>()
  for (const body of bodies) if (!seatFor.has(body.id)) seatFor.set(body.id, body)
  const obstacles = placements.filter((p) => {
    const spec = specOf(specs, p.instrumentId)
    return fixedObstacle(p.instrumentId, spec) || p.instrumentId === 'conductor-unit'
  })
  for (let i = 0; i < placements.length; i++) {
    for (let j = i + 1; j < placements.length; j++) {
      const a = placements[i]
      const b = placements[j]
      const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`
      if (linked.has(key)) continue
      if (frozenObstacle(a, specs) || frozenObstacle(b, specs)) continue
      const push = pushAlongCenters(clearanceParts(a, specs), clearanceParts(b, specs), a, b)
      if (!push) continue
      const aMov = movable.has(a.id)
      const bMov = movable.has(b.id)
      if (!aMov && !bMov) continue
      const ahead = (b.x - a.x) * axes(a.rotation).front.x + (b.y - a.y) * axes(a.rotation).front.y
      let aShare = aMov && bMov ? 0.5 : aMov ? 1 : 0
      if (aMov && bMov && ahead > 0.4) aShare = 0.8
      if (aMov && bMov && ahead < -0.4) aShare = 0.2
      const bShare = aMov && bMov ? 1 - aShare : bMov ? 1 : 0
      const sa = seatFor.get(a.id)
      const sb = seatFor.get(b.id)
      if (sa) addSeat(sa, push.x * aShare * 0.65, push.y * aShare * 0.65)
      if (sb) addSeat(sb, -push.x * bShare * 0.65, -push.y * bShare * 0.65)
    }
  }
  for (const block of obstacles) {
    const zone = obstaclePolys(block, specs)
    for (const placement of placements) {
      if (placement.id === block.id || !movable.has(placement.id)) continue
      const push = pushAlongCenters(iconParts(placement, specs), zone, placement, block)
      if (!push) continue
      const seat = seatFor.get(placement.id)
      if (seat) addSeat(seat, push.x, push.y)
    }
  }
}

function obstaclePolys(p: Placement, specs: InstrumentSpec[]): Pt[][] {
  const spec = specOf(specs, p.instrumentId)
  if (spec.spaceMode === 'block' || p.instrumentId === 'percussion-area') {
    const zone = p.instrumentId === 'percussion-area'
      ? { x: -(p.w ?? 18) / 2, y: -(p.d ?? 12.5) / 2, w: p.w ?? 18, h: p.d ?? 12.5 }
      : blockZone(p, spec)
    return [placedCorners(p, zone, p.rotation)]
  }
  return iconParts(p, specs)
}

interface Pt {
  x: number
  y: number
}

/** Separate along the line between the two anchors so a row stays a row. */
function pushAlongCenters(aParts: Pt[][], bParts: Pt[][], a: Placement, b: Placement): Pt | null {
  let dx = a.x - b.x
  let dy = a.y - b.y
  let len = Math.hypot(dx, dy)
  if (len < 0.08) {
    dx = 1
    dy = 0
    len = 1
  }
  const ux = dx / len
  const uy = dy / len
  let needed = 0
  for (const pa of aParts) {
    for (const pb of bParts) {
      let a0 = Infinity
      let a1 = -Infinity
      let b0 = Infinity
      let b1 = -Infinity
      for (const p of pa) {
        const v = p.x * ux + p.y * uy
        a0 = Math.min(a0, v)
        a1 = Math.max(a1, v)
      }
      for (const p of pb) {
        const v = p.x * ux + p.y * uy
        b0 = Math.min(b0, v)
        b1 = Math.max(b1, v)
      }
      needed = Math.max(needed, Math.min(a1, b1) - Math.max(a0, b0))
    }
  }
  if (needed <= 0.02) return null
  const dist = needed + 0.12
  return { x: ux * dist, y: uy * dist }
}

function clearance(placements: Placement[], aId: string, bId: string, specs: InstrumentSpec[]): number {
  const a = placements.find((p) => p.id === aId)
  const b = placements.find((p) => p.id === bId)
  if (!a || !b) return 99
  let best = Infinity
  for (const pa of clearanceParts(a, specs)) {
    for (const pb of clearanceParts(b, specs)) best = Math.min(best, separation(pa, pb))
  }
  return best
}

function separation(a: Pt[], b: Pt[]): number {
  let tightest = Infinity
  let deepest = 0
  let apart = false
  for (const axis of [...edgeNormals(a), ...edgeNormals(b)]) {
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
    const gap = Math.max(a0, b0) - Math.min(a1, b1)
    if (gap >= 0) {
      apart = true
      tightest = Math.min(tightest, gap)
    } else deepest = Math.max(deepest, -gap)
  }
  return apart ? tightest : -deepest
}

function edgeNormals(poly: Pt[]): Pt[] {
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

function commit(placements: Placement[], seatDelta: Map<string, { x: number; y: number }>): number {
  const summed = new Map<string, { x: number; y: number; n: number }>()
  for (const [key, delta] of seatDelta) {
    const id = key.slice(0, key.lastIndexOf(':'))
    const cur = summed.get(id) ?? { x: 0, y: 0, n: 0 }
    cur.x += delta.x
    cur.y += delta.y
    cur.n += 1
    summed.set(id, cur)
  }
  let step = 0
  for (const placement of placements) {
    const delta = summed.get(placement.id)
    if (!delta || delta.n === 0) continue
    let dx = delta.x / delta.n
    let dy = delta.y / delta.n
    const len = Math.hypot(dx, dy)
    const cap = 0.65
    if (len > cap) {
      dx *= cap / len
      dy *= cap / len
    }
    dx *= 0.7
    dy *= 0.7
    if (placement.instrumentId === 'conductor-unit') continue
    placement.x += dx
    placement.y += dy
    step = Math.max(step, Math.hypot(dx, dy))
  }
  return step
}
