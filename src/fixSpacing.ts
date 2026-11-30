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

const MAX_NEIGHBOR_FEET = 14
const TOLERANCE_FEET = 0.5 / 12

interface Body {
  id: string
  x: number
  y: number
  rotation: number
  family: SpacingFamily
  desk: boolean
}

export function fixSpacing(plot: Plot, selectedIds: string[]): { plot: Plot; movedIds: string[] } {
  const chosen = new Set(selectedIds)
  const limited = chosen.size > 0
  const placements = plot.placements.map((p) => ({ ...p }))
  const movable = new Set(
    placements.filter((p) => canNudge(p, limited, chosen)).map((p) => p.id),
  )
  const links = lockNeighbors(placements.filter((p) => movable.has(p.id)))

  for (let iter = 0; iter < 48; iter++) {
    const byId = new Map(placements.map((p) => [p.id, p]))
    const delta = new Map<string, { x: number; y: number; n: number }>()
    const add = (id: string, dx: number, dy: number) => {
      if (!movable.has(id) || (Math.abs(dx) < 1e-8 && Math.abs(dy) < 1e-8)) return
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

  const movedIds = placements
    .filter((p) => {
      const before = plot.placements.find((q) => q.id === p.id)
      return !!before && Math.hypot(p.x - before.x, p.y - before.y) > 0.02
    })
    .map((p) => p.id)
  return { plot: { ...plot, placements }, movedIds }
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
      x: placement.x,
      y: placement.y,
      rotation: placement.rotation,
      family,
      desk: isDesk(placement.instrumentId),
    })
  }
  const bySection = new Map<string, Body[]>()
  for (const body of bodies) {
    const placement = placements.find((p) => p.id === body.id)!
    const key = placement.section.trim() || placement.instrumentId
    const list = bySection.get(key)
    if (list) list.push(body)
    else bySection.set(key, [body])
  }
  const links: Link[] = []
  const seen = new Set<string>()
  for (const group of bySection.values()) {
    for (const a of group) {
      let side: Body | null = null
      let sideGap = Infinity
      let sideNeg: Body | null = null
      let sideNegGap = Infinity
      let front: Body | null = null
      let frontGap = Infinity
      let back: Body | null = null
      let backGap = Infinity
      const A = axes(a.rotation)
      for (const b of group) {
        if (b.id === a.id) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const lateral = dx * A.right.x + dy * A.right.y
        const forward = dx * A.front.x + dy * A.front.y
        const absL = Math.abs(lateral)
        const absF = Math.abs(forward)
        if (absL < 0.2 && absF < 0.2) continue
        if (absL >= absF && absL <= MAX_NEIGHBOR_FEET) {
          if (lateral > 0 && absL < sideGap) {
            side = b
            sideGap = absL
          }
          if (lateral < 0 && absL < sideNegGap) {
            sideNeg = b
            sideNegGap = absL
          }
        } else if (absF > absL && absF <= MAX_NEIGHBOR_FEET) {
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
  }
  return links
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
