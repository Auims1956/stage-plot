import { createServer } from 'vite'

const INCH = 1 / 12
const TOL = 0.5 * INCH

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const fixMod = await server.ssrLoadModule('/src/fixSpacing.ts')
const layoutMod = await server.ssrLoadModule('/src/alanLayout.ts')
const geom = await server.ssrLoadModule('/src/geometry.ts')
const rules = await server.ssrLoadModule('/src/spacingRules.ts')
const desks = await server.ssrLoadModule('/src/desks.ts')

const failures = []
function check(name, ok, detail) {
  if (!ok) failures.push(`${name}: ${detail}`)
}

const before = layoutMod.alanLayout()
const result = fixMod.fixSpacing(before, [])
const after = result.plot

const moves = after.placements.map((p) => {
  const was = before.placements.find((q) => q.id === p.id)
  return { id: p.id, dist: Math.hypot(p.x - was.x, p.y - was.y), rotation: p.rotation, was: was.rotation }
})
const moved = moves.filter((m) => m.id !== 'cond')
const maxMove = Math.max(...moved.map((m) => m.dist))
const avgMove = moved.reduce((sum, m) => sum + m.dist, 0) / moved.length

for (const item of moves) {
  check(`${item.id} rotation`, Math.abs(item.rotation - item.was) < 0.01, `${item.was} -> ${item.rotation}`)
}
check('shape stays', maxMove < 2, `max move ${maxMove.toFixed(2)} ft`)

const byId = new Map(after.placements.map((p) => [p.id, p]))

function axisGap(a, b) {
  const A = geom.axes(a.rotation)
  const lateral = (b.x - a.x) * A.right.x + (b.y - a.y) * A.right.y
  const forward = (b.x - a.x) * A.front.x + (b.y - a.y) * A.front.y
  return { lateral: Math.abs(lateral), forward: Math.abs(forward) }
}

function expectChain(ids, axis, target, label) {
  for (let i = 0; i < ids.length - 1; i++) {
    const gap = axisGap(byId.get(ids[i]), byId.get(ids[i + 1]))
    const value = axis === 'side' ? gap.lateral : gap.forward
    const errIn = Math.abs(value - target) / INCH
    check(`${label} ${ids[i]}-${ids[i + 1]}`, errIn <= 1, `${value.toFixed(3)} ft vs ${target} (${errIn.toFixed(2)} in)`)
  }
}

expectChain(['v1', 'v2', 'v3', 'v4'], 'row', 5, '1st violin desks')
expectChain(['v5', 'v6', 'v7'], 'row', 5, '2nd violin desks')
expectChain(['c1', 'c2', 'c3'], 'row', 5, 'cello desks')
expectChain(['f1', 'f2', 'f3', 'f4'], 'side', 3.5, 'flutes')
expectChain(['b1', 'b2', 'b3'], 'side', 4, 'basses')

function chairCenters(placement) {
  if (!desks.isDesk(placement.instrumentId)) return [{ x: placement.x, y: placement.y }]
  const parts = desks.deskParts(placement, after.specs)
  return [parts.left, parts.right]
}

for (const id of ['v1', 'a1', 'c1', 'o1']) {
  const placement = byId.get(id)
  const centers = chairCenters(placement)
  const dist = Math.hypot(centers[1].x - centers[0].x, centers[1].y - centers[0].y)
  const errIn = Math.abs(dist - 3.5) / INCH
  check(`${id} desk pair`, errIn <= 1, `${dist.toFixed(3)} ft (${errIn.toFixed(2)} in)`)
}

const arcOrder = ['a1', 'a2', 'a3']
for (let i = 0; i < arcOrder.length - 1; i++) {
  const gap = axisGap(byId.get(arcOrder[i]), byId.get(arcOrder[i + 1]))
  const along = Math.max(gap.lateral, gap.forward)
  const target = gap.lateral >= gap.forward ? 7 : 5
  const errIn = Math.abs(along - target) / INCH
  check(`arc ${arcOrder[i]}`, errIn <= 1, `lat ${gap.lateral.toFixed(2)} fwd ${gap.forward.toFixed(2)}`)
}

const again = fixMod.fixSpacing(after, [])
let drift = 0
for (const placement of after.placements) {
  const next = again.plot.placements.find((p) => p.id === placement.id)
  drift = Math.max(drift, Math.hypot(next.x - placement.x, next.y - placement.y))
}
check('second click stays', drift < 0.05, `${drift.toFixed(3)} ft`)

const angles = ['a1', 'a2', 'a3', 'o1', 'o4'].map((id) => byId.get(id).rotation)
check('arc angles differ', Math.max(...angles) - Math.min(...angles) > 20, angles.map((n) => n.toFixed(0)).join(', '))

console.log(JSON.stringify({
  maxMoveFt: +maxMove.toFixed(3),
  avgMoveFt: +avgMove.toFixed(3),
  secondClickFt: +drift.toFixed(3),
  fluteGaps: ['f1', 'f2', 'f3'].map((id, i) => +axisGap(byId.get(id), byId.get(['f2', 'f3', 'f4'][i])).lateral.toFixed(3)),
  bassGaps: [0, 1].map((i) => +axisGap(byId.get(['b1', 'b2'][i]), byId.get(['b2', 'b3'][i])).lateral.toFixed(3)),
  violinRow: [0, 1, 2].map((i) => +axisGap(byId.get(['v1', 'v2', 'v3'][i]), byId.get(['v2', 'v3', 'v4'][i])).forward.toFixed(3)),
}, null, 2))

await server.close()
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('spacing nudge: ok')
