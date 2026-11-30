import { createServer } from 'vite'

const INCH = 1 / 12
const TOL = 0.5 * INCH

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
})

const fix = await server.ssrLoadModule('/src/fixSpacing.ts')
const factory = await server.ssrLoadModule('/src/factory.ts')

const specs = factory.FACTORY_SPECS
const failures = []

function place(id, instrumentId, x, y, extra = {}) {
  return {
    id,
    instrumentId,
    x,
    y,
    rotation: extra.rotation ?? 0,
    faceConductor: false,
    section: extra.section ?? '',
    standId: null,
  }
}

function plot(placements) {
  return {
    id: 'spacing-test',
    name: 'Spacing test',
    updatedAt: '2026-11-30',
    stage: {
      width: 140,
      depth: 90,
      units: 'ft',
      shape: 'rectangle',
      frontWidth: 140,
      curve: 0,
      grid: 1,
      showGrid: true,
      risers: [],
    },
    placements,
    labels: [],
    hiddenSections: [],
    title: { project: 'Spacing test', studio: '', date: '2026-11-30', notes: '' },
    specs,
    conductorCentered: true,
  }
}

function check(name, ok, detail) {
  if (ok) return
  failures.push(`${name}: ${detail}`)
}

function near(actual, expected, label) {
  const errIn = Math.abs(actual - expected) / INCH
  check(label, errIn <= 0.5, `${actual.toFixed(3)} ft vs ${expected.toFixed(3)} ft (${errIn.toFixed(2)} in)`)
  return errIn
}

function sorted(placements, ids) {
  return ids.map((id) => placements.find((p) => p.id === id)).sort((a, b) => a.x - b.x || a.y - b.y)
}

function gapsAlong(row, axis) {
  const out = []
  for (let i = 0; i < row.length - 1; i++) {
    out.push(axis === 'x' ? row[i + 1].x - row[i].x : row[i + 1].y - row[i].y)
  }
  return out
}

function run(placements, selected = []) {
  return fix.fixSpacing(plot(placements), selected)
}

const fixedOnes = [
  place('cond', 'conductor-unit', 40, 3, { rotation: 180, section: '' }),
  place('piano', 'piano', 8, 8, { section: 'Piano' }),
  place('harp', 'harp', 120, 10, { section: 'Harp' }),
  place('timp', 'timpani', 118, 36, { section: 'Timpani' }),
]

const violins = [
  place('v1', 'violin-desk', 10, 12.2, { section: '1st Violin' }),
  place('v2', 'violin-desk', 18, 11.4, { section: '1st Violin' }),
  place('v3', 'violin-desk', 30, 13.1, { section: '1st Violin' }),
  place('v4', 'violin-desk', 46, 10.4, { section: '1st Violin' }),
  place('v5', 'violin-desk', 11, 20.2, { section: '1st Violin' }),
  place('v6', 'violin-desk', 19, 21.4, { section: '1st Violin' }),
  place('v7', 'violin-desk', 31, 19.6, { section: '1st Violin' }),
  place('v8', 'violin-desk', 44, 22.5, { section: '1st Violin' }),
]
const flutes = [
  place('f1', 'flute', 14, 36, { section: 'Flute' }),
  place('f2', 'flute', 18.2, 36.8, { section: 'Flute' }),
  place('f3', 'flute', 25, 35.2, { section: 'Flute' }),
  place('f4', 'flute', 36, 37.4, { section: 'Flute' }),
  place('f5', 'flute', 15, 43.5, { section: 'Flute' }),
  place('f6', 'flute', 22, 44.8, { section: 'Flute' }),
  place('f7', 'flute', 31, 42.6, { section: 'Flute' }),
]
const horns = [
  place('h1', 'horn', 52, 36.2, { section: 'Horn' }),
  place('h2', 'horn', 58, 35.4, { section: 'Horn' }),
  place('h3', 'horn', 67, 37.1, { section: 'Horn' }),
  place('h4', 'horn', 53, 44, { section: 'Horn' }),
  place('h5', 'horn', 61, 45.2, { section: 'Horn' }),
]
const trumpets = [
  place('t1', 'trumpet', 78, 36, { section: 'Trumpet' }),
  place('t2', 'trumpet', 84, 37.2, { section: 'Trumpet' }),
  place('t3', 'trumpet', 95, 35.1, { section: 'Trumpet' }),
  place('t4', 'trumpet', 79, 44, { section: 'Trumpet' }),
  place('t5', 'trumpet', 90, 45.5, { section: 'Trumpet' }),
]
const basses = [
  place('b1', 'string-bass', 78, 58, { section: 'Bass' }),
  place('b2', 'string-bass', 83, 59.2, { section: 'Bass' }),
  place('b3', 'string-bass', 92, 57.4, { section: 'Bass' }),
  place('b4', 'string-bass', 80, 66, { section: 'Bass' }),
  place('b5', 'string-bass', 89, 67.5, { section: 'Bass' }),
]

const messy = [...fixedOnes, ...violins, ...flutes, ...horns, ...trumpets, ...basses]
const first = run(messy)
const at = new Map(first.plot.placements.map((p) => [p.id, p]))

function expectRow(ids, gap, label) {
  const row = sorted(first.plot.placements, ids)
  const dx = gapsAlong(row, 'x')
  dx.forEach((value, index) => near(value, gap, `${label} side ${index + 1}`))
  const ys = row.map((p) => p.y)
  const spread = Math.max(...ys) - Math.min(...ys)
  check(`${label} line`, spread <= TOL, `y spread ${spread.toFixed(3)} ft`)
  return row
}

function expectPitch(front, back, pitch, label) {
  const fy = avg(front.map((p) => p.y))
  const by = avg(back.map((p) => p.y))
  near(by - fy, pitch, `${label} row`)
}

function avg(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

const vFront = expectRow(['v1', 'v2', 'v3', 'v4'], 7, 'violin desks')
const vBack = expectRow(['v5', 'v6', 'v7', 'v8'], 7, 'violin desks back')
expectPitch(vFront, vBack, 5, 'violin')
check('violin order', vFront.map((p) => p.id).join() === 'v1,v2,v3,v4', vFront.map((p) => p.id).join())

const fFront = expectRow(['f1', 'f2', 'f3', 'f4'], 3.5, 'flutes')
const fBack = expectRow(['f5', 'f6', 'f7'], 3.5, 'flutes back')
expectPitch(fFront, fBack, 4.5, 'flute')

const hornFront = expectRow(['h1', 'h2', 'h3'], 3.5, 'horns')
const hornBack = expectRow(['h4', 'h5'], 3.5, 'horns back')
expectPitch(hornFront, hornBack, 4.5, 'horn')

const trumpetFront = expectRow(['t1', 't2', 't3'], 3.5, 'trumpets')
const trumpetBack = expectRow(['t4', 't5'], 3.5, 'trumpets back')
expectPitch(trumpetFront, trumpetBack, 5, 'trumpet')

const bassFront = expectRow(['b1', 'b2', 'b3'], 4, 'basses')
const bassBack = expectRow(['b4', 'b5'], 4, 'basses back')
expectPitch(bassFront, bassBack, 5, 'bass')

for (const fixed of fixedOnes) {
  const now = at.get(fixed.id)
  check(`${fixed.id} stays`, Math.hypot(now.x - fixed.x, now.y - fixed.y) < 0.001, `${now.x},${now.y}`)
  check(`${fixed.id} rotation`, now.rotation === fixed.rotation, String(now.rotation))
}
for (const before of messy) {
  check(`${before.id} rotation kept`, at.get(before.id).rotation === before.rotation, String(at.get(before.id).rotation))
}

const again = fix.fixSpacing(first.plot, [])
let drift = 0
for (const before of first.plot.placements) {
  const now = again.plot.placements.find((p) => p.id === before.id)
  drift = Math.max(drift, Math.hypot(now.x - before.x, now.y - before.y))
}
check('second click stays put', drift < 0.01, `${drift.toFixed(4)} ft`)

const islands = [
  place('a', 'flute', 10, 20, { section: 'Flute' }),
  place('b', 'flute', 16, 20.4, { section: 'Flute' }),
  place('c', 'flute', 70, 22, { section: 'Flute' }),
  place('d', 'flute', 79, 21.2, { section: 'Flute' }),
]
const split = run(islands)
const left = sorted(split.plot.placements, ['a', 'b'])
const right = sorted(split.plot.placements, ['c', 'd'])
near(left[1].x - left[0].x, 3.5, 'left island')
near(right[1].x - right[0].x, 3.5, 'right island')
check('islands stay apart', right[0].x - left[1].x > 30, `${right[0].x - left[1].x} ft`)

const selectable = [
  place('s1', 'oboe', 10, 12, { section: 'Oboe' }),
  place('s2', 'oboe', 15, 12.4, { section: 'Oboe' }),
  place('s3', 'oboe', 22, 11.6, { section: 'Oboe' }),
  place('s4', 'oboe', 40, 12, { section: 'Oboe' }),
]
const partial = run(selectable, ['s1', 's2', 's3'])
const picked = sorted(partial.plot.placements, ['s1', 's2', 's3'])
near(picked[1].x - picked[0].x, 3.5, 'selected side 1')
near(picked[2].x - picked[1].x, 3.5, 'selected side 2')
const held = partial.plot.placements.find((p) => p.id === 's4')
check('unselected stays', held.x === 40 && held.y === 12, `${held.x},${held.y}`)

const center = { x: 50, y: 8 }
const radius = 30
const arcIds = []
const arcPlacements = []
for (const [row, extra] of [[0, 0], [1, 8]]) {
  const angles = [-24, -12, 1, 15, 26].map((deg) => (deg * Math.PI) / 180)
  angles.forEach((angle, index) => {
    const id = `arc${row}-${index}`
    arcIds.push(id)
    const r = radius + extra
    arcPlacements.push(
      place(id, 'violin-desk', center.x + r * Math.sin(angle), center.y + r * Math.cos(angle), {
        section: '1st Violin',
      }),
    )
  })
}
const arced = run(arcPlacements)
const arcFront = [0, 1, 2, 3, 4].map((i) => arced.plot.placements.find((p) => p.id === `arc0-${i}`))
const arcBack = [0, 1, 2, 3, 4].map((i) => arced.plot.placements.find((p) => p.id === `arc1-${i}`))
const byAngle = (row) => [...row].sort((a, b) => Math.atan2(a.x - center.x, a.y - center.y) - Math.atan2(b.x - center.x, b.y - center.y))
const frontArc = byAngle(arcFront)
const backArc = byAngle(arcBack)
for (let i = 0; i < frontArc.length - 1; i++) {
  near(Math.hypot(frontArc[i + 1].x - frontArc[i].x, frontArc[i + 1].y - frontArc[i].y), 7, `arc chord ${i + 1}`)
}
for (let i = 0; i < frontArc.length; i++) {
  near(Math.hypot(backArc[i].x - frontArc[i].x, backArc[i].y - frontArc[i].y), 5, `arc radial ${i + 1}`)
}

const measured = {
  violinSide: gapsAlong(vFront, 'x').map((n) => +n.toFixed(3)),
  violinRow: +(avg(vBack.map((p) => p.y)) - avg(vFront.map((p) => p.y))).toFixed(3),
  fluteSide: gapsAlong(fFront, 'x').map((n) => +n.toFixed(3)),
  fluteRow: +(avg(fBack.map((p) => p.y)) - avg(fFront.map((p) => p.y))).toFixed(3),
  hornSide: gapsAlong(hornFront, 'x').map((n) => +n.toFixed(3)),
  hornRow: +(avg(hornBack.map((p) => p.y)) - avg(hornFront.map((p) => p.y))).toFixed(3),
  trumpetSide: gapsAlong(trumpetFront, 'x').map((n) => +n.toFixed(3)),
  trumpetRow: +(avg(trumpetBack.map((p) => p.y)) - avg(trumpetFront.map((p) => p.y))).toFixed(3),
  bassSide: gapsAlong(bassFront, 'x').map((n) => +n.toFixed(3)),
  bassRow: +(avg(bassBack.map((p) => p.y)) - avg(bassFront.map((p) => p.y))).toFixed(3),
  arcChord: +Math.hypot(frontArc[1].x - frontArc[0].x, frontArc[1].y - frontArc[0].y).toFixed(3),
  arcRadial: +Math.hypot(backArc[0].x - frontArc[0].x, backArc[0].y - frontArc[0].y).toFixed(3),
  secondClickDriftFt: +drift.toFixed(4),
}
console.log(JSON.stringify(measured, null, 2))

await server.close()
if (failures.length) {
  console.error(failures.join('\n'))
  process.exit(1)
}
console.log('spacing snap: ok')
