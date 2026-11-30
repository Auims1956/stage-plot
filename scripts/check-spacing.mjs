import { readFileSync } from 'node:fs'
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
const storage = await server.ssrLoadModule('/src/storage.ts')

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

const bundle = storage.parseBundle(readFileSync(new URL('../fixtures/alan-real.json', import.meta.url), 'utf8'))
const rawPlot = bundle.plots[0]
check('saved desk spaceMode is none', rawPlot.specs.find((s) => s.id === 'violin-desk').spaceMode === 'none', rawPlot.specs.find((s) => s.id === 'violin-desk').spaceMode)
const real = storage.preparePlot(structuredClone(rawPlot))
const deskSpec = real.specs.find((s) => s.id === 'violin-desk')
check('mergeSpecs keeps desks in spacing', deskSpec.spaceMode === 'row', deskSpec.spaceMode)
const realResult = fixMod.fixSpacing(real, [])
const realAfter = realResult.plot
const realMoves = realAfter.placements.map((p) => {
  const was = real.placements.find((q) => q.id === p.id)
  return { id: p.id, instrumentId: p.instrumentId, dist: Math.hypot(p.x - was.x, p.y - was.y), rotation: p.rotation, wasRot: was.rotation }
})
const realMoved = realMoves.filter((m) => m.instrumentId !== 'conductor-unit')
const realMax = Math.max(...realMoved.map((m) => m.dist))
const realAvg = realMoved.reduce((sum, m) => sum + m.dist, 0) / realMoved.length
check('alan desks move', realResult.movedIds.some((id) => real.placements.find((p) => p.id === id)?.instrumentId.endsWith('-desk')), realResult.movedIds.length)
check('alan conductor stays', realMoves.find((m) => m.instrumentId === 'conductor-unit').dist < 0.01, 'conductor moved')
for (const item of realMoves) {
  check(`alan ${item.id.slice(0, 8)} rotation`, Math.abs(item.rotation - item.wasRot) < 0.01, `${item.wasRot} -> ${item.rotation}`)
}
const realById = new Map(realAfter.placements.map((p) => [p.id, p]))
function realChain(ids, axis, target, label) {
  for (let i = 0; i < ids.length - 1; i++) {
    const gap = axisGap(realById.get(ids[i]), realById.get(ids[i + 1]))
    const value = axis === 'side' ? gap.lateral : gap.forward
    const errIn = Math.abs(value - target) / INCH
    check(`${label} ${i}`, errIn <= 1, `${value.toFixed(3)} ft vs ${target} (${errIn.toFixed(2)} in)`)
  }
}
const frontIds = ['eaf2c251-bbcb-47b0-bacc-f59dc1d64e0f', 'b22bedee-7a63-425e-bc56-0ac047e8b830', 'd39eaa4e-96ac-4f58-8721-34cf9a6cba2f', 'e93594fa-1c76-4b38-a657-55c1ec90c01b']
realChain(frontIds, 'row', 5, 'alan front violins')
const frontGaps = []
for (let i = 0; i < frontIds.length - 1; i++) {
  const gap = axisGap(realById.get(frontIds[i]), realById.get(frontIds[i + 1]))
  frontGaps.push(gap)
  check(`alan front lateral ${i}`, gap.lateral < 0.08, `${gap.lateral.toFixed(3)} ft`)
}
const frontSpread = Math.max(...frontGaps.map((g) => g.forward)) - Math.min(...frontGaps.map((g) => g.forward))
check('alan front gaps equal', frontSpread < 0.04, `${frontSpread.toFixed(3)} ft`)
realChain(
  ['6953126b-f6bc-4998-8641-01ffba032446', '9b2be51a-d58c-4af6-b7d5-b272d5d68aed', '283eec12-f81f-4086-92d3-86690951509d'],
  'row',
  5,
  'alan cellos',
)
realChain(
  ['9dff6657-e687-4e42-b6f8-cd20c92c2b89', '74e8787e-cd68-4b28-ba6b-b0010ceecae4', '8228c5e1-202e-4f48-bddf-f753e20f63a5', 'f023c28f-4c99-4942-94f7-bf4b6cead21a'],
  'side',
  3.5,
  'alan winds',
)
realChain(
  ['21998673-376d-455f-bac0-189d8fdab473', '957923e9-e67a-4ed5-9af4-dc068b8f3d25', '7bd96670-5464-4fe5-b9b2-0e7cc489d319'],
  'side',
  4,
  'alan basses',
)
const sampleDesk = realById.get('e93594fa-1c76-4b38-a657-55c1ec90c01b')
const sampleParts = desks.deskParts(sampleDesk, realAfter.specs)
const pair = Math.hypot(sampleParts.right.x - sampleParts.left.x, sampleParts.right.y - sampleParts.left.y)
check('alan desk chairs 42 in', Math.abs(pair - 3.5) / INCH <= 0.2, `${pair.toFixed(3)} ft`)
const realAgain = fixMod.fixSpacing(realAfter, [])
let realDrift = 0
for (const placement of realAfter.placements) {
  const next = realAgain.plot.placements.find((p) => p.id === placement.id)
  realDrift = Math.max(realDrift, Math.hypot(next.x - placement.x, next.y - placement.y))
}
check('alan second click stays', realDrift < 0.05, `${realDrift.toFixed(3)} ft`)

console.log(JSON.stringify({
  maxMoveFt: +maxMove.toFixed(3),
  avgMoveFt: +avgMove.toFixed(3),
  secondClickFt: +drift.toFixed(3),
  fluteGaps: ['f1', 'f2', 'f3'].map((id, i) => +axisGap(byId.get(id), byId.get(['f2', 'f3', 'f4'][i])).lateral.toFixed(3)),
  bassGaps: [0, 1].map((i) => +axisGap(byId.get(['b1', 'b2'][i]), byId.get(['b2', 'b3'][i])).lateral.toFixed(3)),
  violinRow: [0, 1, 2].map((i) => +axisGap(byId.get(['v1', 'v2', 'v3'][i]), byId.get(['v2', 'v3', 'v4'][i])).forward.toFixed(3)),
  alan: {
    maxMoveFt: +realMax.toFixed(3),
    avgMoveFt: +realAvg.toFixed(3),
    secondClickFt: +realDrift.toFixed(3),
    moved: realResult.movedIds.length,
  },
}, null, 2))

await server.close()
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('spacing nudge: ok')
