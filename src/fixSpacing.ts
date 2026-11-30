import { isDesk } from './desks'
import { axes } from './geometry'
import { familyOf, rowPitchFeet, sideCenterFeet, type SpacingFamily } from './spacingRules'
import type { Placement, Plot } from './types'

/**
 * Nudge the layout that is already on the page onto Alan's gaps.
 * Neighbor pairs keep their order and the section keeps its shape: arcs and
 * angles stay, because only the along-axis gap is corrected.
 * Rotations are not touched. Conductor, piano, harp, timpani, and percussion stay put.
 */

const MAX_NEIGHBOR_FEET = 30
const TOLERANCE_FEET = 0.5 / 12

interface Body {
  id: string
  section: string
  x: number
  y: number
  rotation: number
  family: SpacingFamily
  desk: boolean
}

export function fixSpacing(plot: Plot, selectedIds: string[]): { plot: Plot; movedIds: string[] } {
  // A stray selection (the conductor, a label, or ids from another plot) used
  // to make this a no-op. Only a selection of family players limits the nudge.
  const chosen = new Set(
    selectedIds.filter((id) => plot.placements.some((p) => p.id === id && familyOf(p.instrumentId))),
  )
  const limited = chosen.size > 0
  const placements = plot.placements.map((p) => ({ ...p }))
  const movable = new Set(
    placements.filter((p) => canNudge(p, limited, chosen)).map((p) => p.id),
  )
  const movablePlacements = placements.filter((p) => movable.has(p.id))
  const locked = straightenDeskLines(movablePlacements)
  const scope = placements.filter((p) => movable.has(p.id))
  for (let pass = 0; pass < 6; pass++) {
    const snapshot = placements.map((p) => ({ id: p.id, x: p.x, y: p.y }))
    relax(placements, movable, locked, lockNeighbors(scope))
    let passMove = 0
    for (const placement of placements) {
      const was = snapshot.find((p) => p.id === placement.id)
      if (was) passMove = Math.max(passMove, Math.hypot(placement.x - was.x, placement.y - was.y))
    }
    if (passMove < 0.02) break
  }
  const movedIds = placements
    .filter((p) => {
      const before = plot.placements.find((q) => q.id === p.id)
      return !!before && Math.hypot(p.x - before.x, p.y - before.y) > 0.02
    })
    .map((p) => p.id)
  return { plot: { ...plot, placements }, movedIds }
}

function relax(placements: Placement[], movable: Set<string>, locked: Set<string>, links: Link[]) {
  for (let iter = 0; iter < 64; iter++) {
    const byId = new Map(placements.map((p) => [p.id, p]))
    const delta = new Map<string, { x: number; y: number; n: number }>()
    const add = (id: string, dx: number, dy: number) => {
      if (!movable.has(id) || locked.has(id) || (Math.abs(dx) < 1e-8 && Math.abs(dy) < 1e-8)) return
      const cur = delta.get(id) ?? { x: 0, y: 0, n: 0 }
      cur.x += dx
      cur.y += dy
      cur.n += 1
      delta.set(id, cur)
    }
    let worst = 0
    for (const link of links) {
      const a = byId.get(link.a)
      const b = byId.get(link.b)
      if (!a || !b) continue
      const A = axes(a.rotation)
      const dir = link.axis === 'side' ? A.right : A.front
      const signed = (b.x - a.x) * dir.x + (b.y - a.y) * dir.y
      const sign = Math.sign(signed) || 1
      const gap = Math.abs(signed)
      const err = gap - link.target
      worst = Math.max(worst, Math.abs(err))
      if (Math.abs(err) < TOLERANCE_FEET) continue
      const shift = sign * err * 0.55
      const shareA = movable.has(a.id) && movable.has(b.id) ? 0.5 : movable.has(a.id) ? 1 : 0
      const shareB = movable.has(a.id) && movable.has(b.id) ? 0.5 : movable.has(b.id) ? 1 : 0
      add(a.id, dir.x * shift * shareA, dir.y * shift * shareA)
      add(b.id, -dir.x * shift * shareB, -dir.y * shift * shareB)
    }
    if (worst < TOLERANCE_FEET) break
    for (const placement of placements) {
      const step = delta.get(placement.id)
      if (!step || step.n === 0) continue
      placement.x += step.x / step.n
      placement.y += step.y / step.n
    }
  }
}

/**
 * Desks that already sit in a straight line, one behind the next, are spaced
 * at exactly one row pitch along their facing, on a single lateral line, so
 * each stand lands directly behind the chairs in front of it.
 * Those desks are locked. Later nudges move their neighbors, not the line.
 */
function straightenDeskLines(placements: Placement[]): Set<string> {
  const locked = new Set<string>()
  const desks = placements.filter((p) => isDesk(p.instrumentId))
  const remaining = [...desks].sort((a, b) => a.rotation - b.rotation)
  const clusters: Placement[][] = []
  for (const desk of remaining) {
    const cluster = clusters.find((group) => {
      if (group[0].section.trim() !== desk.section.trim()) return false
      const mean = group.reduce((sum, item) => sum + item.rotation, 0) / group.length
      return Math.abs(desk.rotation - mean) < 18
    })
    if (cluster) cluster.push(desk)
    else clusters.push([desk])
  }
  for (const group of clusters) {
    if (group.length < 2) continue
    const rot = group.reduce((sum, item) => sum + item.rotation, 0) / group.length
    const A = axes(rot)
    const projected = group
      .map((p) => ({
        p,
        f: p.x * A.front.x + p.y * A.front.y,
        l: p.x * A.right.x + p.y * A.right.y,
      }))
      .sort((a, b) => a.f - b.f)
    let run = [projected[0]]
    const runs: typeof projected[] = []
    for (let i = 1; i < projected.length; i++) {
      const df = projected[i].f - projected[i - 1].f
      const dl = projected[i].l - projected[i - 1].l
      if (df > 0.4 && Math.abs(dl) < 1.2) run.push(projected[i])
      else {
        if (run.length >= 3) runs.push(run)
        run = [projected[i]]
      }
    }
    if (run.length >= 3) runs.push(run)
    for (const row of runs) {
      const pitch = rowPitchFeet('strings')
      // Keep the desk closest to the conductor where it is, and pull every desk behind it up to a 5 ft pitch.
      const head = row[row.length - 1]
      row.forEach((item, index) => {
        const f = head.f - (row.length - 1 - index) * pitch
        item.p.x = A.front.x * f + A.right.x * head.l
        item.p.y = A.front.y * f + A.right.y * head.l
        locked.add(item.p.id)
      })
    }
  }
  return locked
}

function canNudge(p: Placement, limited: boolean, chosen: Set<string>): boolean {
  if (limited && !chosen.has(p.id)) return false
  if (p.instrumentId === 'conductor-unit' || p.instrumentId === 'piano' || p.instrumentId === 'harp' || p.instrumentId === 'music-stand') {
    return false
  }
  return familyOf(p.instrumentId) != null
}

interface Link {
  a: string
  b: string
  axis: 'side' | 'row'
  target: number
}

function lockNeighbors(placements: Placement[]): Link[] {
  const bodies: Body[] = []
  for (const placement of placements) {
    const family = familyOf(placement.instrumentId)
    if (!family) continue
    bodies.push({
      id: placement.id,
      section: placement.section.trim() || placement.instrumentId,
      x: placement.x,
      y: placement.y,
      rotation: placement.rotation,
      family,
      desk: isDesk(placement.instrumentId),
    })
  }
  const links: Link[] = []
  const seen = new Set<string>()
  for (const a of bodies) {
    let side: Body | null = null
      let sideGap = Infinity
      let sideNeg: Body | null = null
      let sideNegGap = Infinity
      let front: Body | null = null
      let frontGap = Infinity
      let back: Body | null = null
      let backGap = Infinity
      const A = axes(a.rotation)
      for (const b of bodies) {
        if (b.id === a.id) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const apart = Math.hypot(dx, dy)
        if (a.section !== b.section && apart > 7) continue
        const lateral = dx * A.right.x + dy * A.right.y
        const forward = dx * A.front.x + dy * A.front.y
        const absL = Math.abs(lateral)
        const absF = Math.abs(forward)
        if (absL < 0.2 && absF < 0.2) continue
        if (absL >= absF && absL <= MAX_NEIGHBOR_FEET && !someoneBetween(bodies, a, b, 'side')) {
          if (lateral > 0 && absL < sideGap) {
            side = b
            sideGap = absL
          }
          if (lateral < 0 && absL < sideNegGap) {
            sideNeg = b
            sideNegGap = absL
          }
        } else if (absF > absL && absF <= MAX_NEIGHBOR_FEET && !someoneBetween(bodies, a, b, 'row')) {
          if (forward > 0 && absF < frontGap) {
            front = b
            frontGap = absF
          }
          if (forward < 0 && absF < backGap) {
            back = b
            backGap = absF
          }
        }
      }
      if (side) remember(links, seen, a, side, 'side')
      if (sideNeg) remember(links, seen, a, sideNeg, 'side')
      if (front) remember(links, seen, a, front, 'row')
      if (back) remember(links, seen, a, back, 'row')
  }
  return links
}

function someoneBetween(bodies: Body[], a: Body, b: Body, axis: 'side' | 'row'): boolean {
  const A = axes(a.rotation)
  const along = (body: Body) => {
    const dx = body.x - a.x
    const dy = body.y - a.y
    return axis === 'side'
      ? dx * A.right.x + dy * A.right.y
      : dx * A.front.x + dy * A.front.y
  }
  const across = (body: Body) => {
    const dx = body.x - a.x
    const dy = body.y - a.y
    return axis === 'side'
      ? dx * A.front.x + dy * A.front.y
      : dx * A.right.x + dy * A.right.y
  }
  const target = along(b)
  const slack = Math.abs(across(b)) + 4
  for (const other of bodies) {
    if (other.id === a.id || other.id === b.id) continue
    const slot = along(other)
    if (Math.sign(slot) !== Math.sign(target) || Math.sign(slot) === 0) continue
    if (Math.abs(slot) < Math.abs(target) - 0.3 && Math.abs(across(other)) < slack) return true
  }
  return false
}

function remember(links: Link[], seen: Set<string>, a: Body, b: Body, axis: 'side' | 'row') {
  const key = `${[a.id, b.id].sort().join('|')}|${axis}`
  if (seen.has(key)) return
  seen.add(key)
  const base = axis === 'side'
    ? Math.max(sideCenterFeet(a.family), sideCenterFeet(b.family))
    : Math.max(rowPitchFeet(a.family), rowPitchFeet(b.family))
  const extra = (body: Body) => (axis === 'side' && body.desk ? base / 2 : 0)
  links.push({ a: a.id, b: b.id, axis, target: base + extra(a) + extra(b) })
}
