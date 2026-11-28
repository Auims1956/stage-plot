/**
 * Author every stage-plot icon in inches (12 units = 1 ft).
 * Seated chairs are exactly 24 units wide (2 ft). Shoulder span is 17 units
 * on every figure, so standing icons match the seated body when scaled
 * from shoulders. Instruments are drawn at natural plan size beside that body.
 *
 * Run: node scripts/draw-icons.mjs
 */
console.error('Superseded by scripts/prepare_user_icons.py and scripts/draw_custom.py')
process.exit(1)
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'src/icons/assets')
mkdirSync(outDir, { recursive: true })

const CHAIR_W = 24
const SHOULDER = 17
const STROKE = 1.15

function n(v) {
  return Math.round(v * 100) / 100
}

function ctx() {
  const parts = []
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const mark = (x, y) => {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  const path = (d, pts) => {
    for (const [x, y] of pts) mark(x, y)
    parts.push(`<path d="${d}"/>`)
  }
  return {
    path,
    circle(cx, cy, r) {
      mark(cx - r, cy - r)
      mark(cx + r, cy + r)
      parts.push(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"/>`)
    },
    ellipse(cx, cy, rx, ry) {
      mark(cx - rx, cy - ry)
      mark(cx + rx, cy + ry)
      parts.push(`<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}"/>`)
    },
    rect(x, y, w, h, rx = 0) {
      mark(x, y)
      mark(x + w, y + h)
      parts.push(
        `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(rx)}"/>`,
      )
    },
    line(x1, y1, x2, y2) {
      mark(x1, y1)
      mark(x2, y2)
      parts.push(
        `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"/>`,
      )
    },
    finish() {
      const pad = STROKE + 1.2
      minX -= pad
      minY -= pad
      maxX += pad
      maxY += pad
      return {
        inner: parts.join(''),
        minX,
        minY,
        w: maxX - minX,
        h: maxY - minY,
      }
    },
  }
}

/** Seated player facing +y. Chair outer width is exactly 24. Shoulders span 17. */
function seated(c, cx, seat, hair = 'short') {
  const left = cx - CHAIR_W / 2
  const right = cx + CHAIR_W / 2
  c.line(left, seat - 1, left, seat - 13)
  c.line(right, seat - 1, right, seat - 13)
  c.path(`M ${n(left)} ${n(seat - 13)} Q ${n(cx)} ${n(seat - 17.5)} ${n(right)} ${n(seat - 13)}`, [
    [left, seat - 13],
    [cx, seat - 17.5],
    [right, seat - 13],
  ])
  c.path(`M ${n(left + 1.5)} ${n(seat - 11)} Q ${n(cx)} ${n(seat - 14.2)} ${n(right - 1.5)} ${n(seat - 11)}`, [
    [left + 1.5, seat - 11],
    [right - 1.5, seat - 11],
  ])
  c.rect(left + 1.2, seat - 5, CHAIR_W - 2.4, 15, 1.6)
  c.circle(cx, seat - 9.2, 3.65)
  if (hair === 'pony') {
    c.path(`M ${n(cx + 1.5)} ${n(seat - 12)} q 9 -11 5 0`, [
      [cx + 1.5, seat - 12],
      [cx + 12, seat - 18],
      [cx + 6.5, seat - 12],
    ])
    c.circle(cx + 9.5, seat - 16.5, 1.35)
  } else if (hair === 'short') {
    c.path(`M ${n(cx - 3.3)} ${n(seat - 11.6)} Q ${n(cx)} ${n(seat - 14.4)} ${n(cx + 3.3)} ${n(seat - 11.6)}`, [
      [cx - 3.3, seat - 11.6],
      [cx, seat - 14.4],
      [cx + 3.3, seat - 11.6],
    ])
  }
  c.path(`M ${n(cx - 3.6)} ${n(seat - 9)} q -2.2 1.2 0 2.5`, [
    [cx - 5.6, seat - 8],
    [cx - 3.6, seat - 6.5],
  ])
  c.path(`M ${n(cx + 3.6)} ${n(seat - 9)} q 2.2 1.2 0 2.5`, [
    [cx + 5.6, seat - 8],
    [cx + 3.6, seat - 6.5],
  ])
  c.line(cx - 1.15, seat - 5.6, cx - 1.15, seat - 2.4)
  c.line(cx + 1.15, seat - 5.6, cx + 1.15, seat - 2.4)
  const sh = SHOULDER / 2
  c.path(`M ${n(cx - sh)} ${n(seat - 1.2)} Q ${n(cx)} ${n(seat + 3.2)} ${n(cx + sh)} ${n(seat - 1.2)}`, [
    [cx - sh, seat - 1.2],
    [cx, seat + 3.2],
    [cx + sh, seat - 1.2],
  ])
  c.path(
    `M ${n(cx - 6.4)} ${n(seat - 0.4)} L ${n(cx - 5.1)} ${n(seat + 9)} Q ${n(cx)} ${n(seat + 12.2)} ${n(cx + 5.1)} ${n(seat + 9)} L ${n(cx + 6.4)} ${n(seat - 0.4)}`,
    [
      [cx - 6.4, seat - 0.4],
      [cx - 5.1, seat + 9],
      [cx + 5.1, seat + 9],
      [cx + 6.4, seat - 0.4],
    ],
  )
  c.path(`M ${n(cx - 4.6)} ${n(seat + 10)} Q ${n(cx - 7.2)} ${n(seat + 22)} ${n(cx - 5.2)} ${n(seat + 29)}`, [
    [cx - 4.6, seat + 10],
    [cx - 7.2, seat + 22],
    [cx - 5.2, seat + 29],
  ])
  c.path(`M ${n(cx + 4.6)} ${n(seat + 10)} Q ${n(cx + 7.2)} ${n(seat + 22)} ${n(cx + 5.2)} ${n(seat + 29)}`, [
    [cx + 4.6, seat + 10],
    [cx + 7.2, seat + 22],
    [cx + 5.2, seat + 29],
  ])
  c.ellipse(cx - 6.2, seat + 31.2, 4.3, 2.35)
  c.ellipse(cx + 6.2, seat + 31.2, 4.3, 2.35)
}

function armsDown(c, cx, seat) {
  c.path(`M ${n(cx - 8)} ${n(seat + 1)} Q ${n(cx - 12)} ${n(seat + 9)} ${n(cx - 7)} ${n(seat + 14)}`, [
    [cx - 8, seat + 1],
    [cx - 12, seat + 9],
    [cx - 7, seat + 14],
  ])
  c.path(`M ${n(cx + 8)} ${n(seat + 1)} Q ${n(cx + 12)} ${n(seat + 9)} ${n(cx + 7)} ${n(seat + 14)}`, [
    [cx + 8, seat + 1],
    [cx + 12, seat + 9],
    [cx + 7, seat + 14],
  ])
}

/** Standing figure. Head toward smaller y, feet toward larger y. Shoulder span is 17. */
function standing(c, cx, shoulderY) {
  const headY = shoulderY - 8.2
  const hipY = shoulderY + 10
  const footY = shoulderY + 28
  c.circle(cx, headY, 3.65)
  c.path(`M ${n(cx - 3.2)} ${n(headY - 2.4)} Q ${n(cx)} ${n(headY - 5)} ${n(cx + 3.2)} ${n(headY - 2.4)}`, [
    [cx - 3.2, headY - 2.4],
    [cx, headY - 5],
    [cx + 3.2, headY - 2.4],
  ])
  const sh = SHOULDER / 2
  c.path(`M ${n(cx - sh)} ${n(shoulderY)} Q ${n(cx)} ${n(shoulderY + 3.4)} ${n(cx + sh)} ${n(shoulderY)}`, [
    [cx - sh, shoulderY],
    [cx, shoulderY + 3.4],
    [cx + sh, shoulderY],
  ])
  c.path(
    `M ${n(cx - 6.2)} ${n(shoulderY + 1)} L ${n(cx - 4.6)} ${n(hipY)} Q ${n(cx)} ${n(hipY + 2.4)} ${n(cx + 4.6)} ${n(hipY)} L ${n(cx + 6.2)} ${n(shoulderY + 1)}`,
    [
      [cx - 6.2, shoulderY],
      [cx - 4.6, hipY],
      [cx + 4.6, hipY],
      [cx + 6.2, shoulderY],
    ],
  )
  c.line(cx - 3.2, hipY, cx - 3.4, footY - 2)
  c.line(cx + 3.2, hipY, cx + 3.4, footY - 2)
  c.ellipse(cx - 4.2, footY, 4.1, 2.2)
  c.ellipse(cx + 4.2, footY, 4.1, 2.2)
  return { headY, shoulderY, footY }
}

function violinFamily(c, cx, seat, scale = 1) {
  const bx = cx + 10
  const by = seat - 2
  c.ellipse(bx, by, 4.2 * scale, 6.4 * scale)
  c.line(bx - 2, by + 4, cx + 20, seat + 14)
  c.circle(cx + 21, seat + 15.2, 1.7 * scale)
  c.line(cx + 2, seat - 6, cx + 18, seat + 8)
}

function add(list, spec) {
  const c = ctx()
  const anchor = spec.draw(c)
  const fin = c.finish()
  const relX = anchor[0] - fin.minX
  const relY = anchor[1] - fin.minY
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(fin.w)} ${n(fin.h)}" fill="none" stroke="#161616" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round">
  <g fill="none" stroke="#161616" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${n(-fin.minX)} ${n(-fin.minY)})">
    ${fin.inner}
  </g>
</svg>
`
  list.push({
    ...spec,
    svg,
    vbW: fin.w,
    vbH: fin.h,
    anchorX: relX,
    anchorY: relY,
  })
}

const icons = []

add(icons, {
  id: 'violin',
  name: 'Violin',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    violinFamily(c, 0, 0, 1)
    return [0, 0]
  },
})

add(icons, {
  id: 'violin-female',
  name: 'Violin',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'pony')
    armsDown(c, 0, 0)
    violinFamily(c, 0, 0, 1)
    return [0, 0]
  },
})

add(icons, {
  id: 'viola',
  name: 'Viola',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    violinFamily(c, 0, 0, 1.18)
    return [0, 0]
  },
})

add(icons, {
  id: 'cello',
  name: 'Cello',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    c.ellipse(1, 16, 8.2, 12.5)
    c.line(-2, 6, 8, -8)
    c.circle(9.2, -9.4, 1.8)
    c.line(-10, 8, 12, 22)
    c.line(1, 28, 1.4, 38)
    return [0, 0]
  },
})

add(icons, {
  id: 'string-bass',
  name: 'Double bass',
  scale: 'shoulder',
  chairUnits: 0,
  shoulderUnits: SHOULDER,
  spanUnits: SHOULDER,
  spanFeet: (SHOULDER / CHAIR_W) * 2,
  baseRotation: 0,
  draw(c) {
    standing(c, 8, 0)
    c.ellipse(-10, 6, 11, 16)
    c.path('M -14 -6 Q -8 -28 2 -36', [
      [-14, -6],
      [-8, -28],
      [2, -36],
    ])
    c.circle(3, -38, 2.1)
    c.line(-22, 4, 6, 14)
    c.circle(-1, 22, 1.3)
    return [8, 4]
  },
})

add(icons, {
  id: 'flute',
  name: 'Flute',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    c.line(2, -2, -26, 2)
    c.circle(-26.6, 2.15, 1.15)
    for (const x of [-6, -10, -14, -18]) c.circle(x, 0.6, 0.7)
    return [0, 0]
  },
})

add(icons, {
  id: 'oboe',
  name: 'Oboe',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    c.line(0.4, -4, 0.8, 20)
    c.circle(0.85, 21, 1.15)
    c.line(-0.6, -4, 0.2, -7)
    return [0, 0]
  },
})

add(icons, {
  id: 'clarinet',
  name: 'Clarinet',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    c.line(1, -4, 2, 26)
    c.path('M 0.6 24 L 4.2 29 L 1.2 29.4 Z', [
      [0.6, 24],
      [4.2, 29],
      [1.2, 29.4],
    ])
    return [0, 0]
  },
})

add(icons, {
  id: 'bass-clarinet',
  name: 'Bass clarinet',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    c.path('M 2 -2 C 6 6 6 16 2 24', [
      [2, -2],
      [6, 16],
      [2, 24],
    ])
    c.path('M 2 22 Q -4 30 -8 26', [
      [2, 22],
      [-4, 30],
      [-8, 26],
    ])
    c.circle(-8.4, 25.2, 2.3)
    c.path('M 1 -2 Q 4 -8 1 -10', [
      [1, -2],
      [4, -8],
      [1, -10],
    ])
    return [0, 0]
  },
})

add(icons, {
  id: 'bassoon',
  name: 'Bassoon',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    c.path('M -4 2 C -14 8 -16 22 -10 32', [
      [-4, 2],
      [-16, 18],
      [-10, 32],
    ])
    c.circle(-9.2, 33.2, 2.2)
    c.path('M -4 2 Q 2 -6 0 -10', [
      [-4, 2],
      [2, -6],
      [0, -10],
    ])
    c.line(-12, 14, -6, 18)
    return [0, 0]
  },
})

add(icons, {
  id: 'contrabassoon',
  name: 'Contrabassoon',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    c.path('M 2 4 C 16 8 18 28 -2 34 C -18 38 -22 18 -8 10', [
      [2, 4],
      [18, 20],
      [-2, 34],
      [-22, 22],
      [-8, 10],
    ])
    c.circle(14, 16, 2.6)
    c.path('M 0 2 Q 2 -8 -1 -11', [
      [0, 2],
      [2, -8],
      [-1, -11],
    ])
    return [0, 0]
  },
})

add(icons, {
  id: 'horn',
  name: 'Horn',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    c.circle(-1, 6, 7.2)
    c.circle(-1, 6, 3.6)
    c.path('M -6 1 Q -14 -8 -8 -14', [
      [-6, 1],
      [-14, -8],
      [-8, -14],
    ])
    c.ellipse(-7.2, -15.2, 3.4, 2.5)
    return [0, 0]
  },
})

add(icons, {
  id: 'trumpet',
  name: 'Trumpet',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    c.line(0, -2, 1, 16)
    c.path('M -1.2 14 L -4.2 22 L 6.4 22 L 3.4 14 Z', [
      [-1.2, 14],
      [-4.2, 22],
      [6.4, 22],
      [3.4, 14],
    ])
    c.circle(-2.2, 8, 0.8)
    c.circle(0.2, 7.2, 0.8)
    c.circle(2.4, 8, 0.8)
    return [0, 0]
  },
})

add(icons, {
  id: 'trombone',
  name: 'Trombone',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    c.line(-1.6, 2, -2.4, 46)
    c.line(1.4, 2, 0.6, 46)
    c.path('M -3.2 44 L -5 54 L 3.4 54 L 1.8 44', [
      [-3.2, 44],
      [-5, 54],
      [3.4, 54],
      [1.8, 44],
    ])
    return [0, 0]
  },
})

add(icons, {
  id: 'tuba',
  name: 'Tuba',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    c.circle(2, 8, 8)
    c.circle(2, 8, 4)
    c.circle(-10, -8, 7.5)
    c.circle(-10, -8, 3.2)
    c.path('M -4 2 Q -12 0 -10 -2', [
      [-4, 2],
      [-12, 0],
      [-10, -2],
    ])
    return [0, 0]
  },
})

function desk(c, width, depth, lipAtTop = true, ox = 0, oy = 0) {
  const x = ox - width / 2
  const y = oy
  c.rect(x, y, width, depth, 0.6)
  const lipY = y + (lipAtTop ? 1.15 : depth - 1.15)
  c.line(x + 0.8, lipY, x + width - 0.8, lipY)
  const stemX = ox
  const stemTop = y + depth
  c.line(stemX, stemTop - 0.2, stemX, stemTop + 7)
  c.line(stemX, stemTop + 5, ox - width * 0.42, stemTop + 16)
  c.line(stemX, stemTop + 5, ox + width * 0.42, stemTop + 16)
  c.line(stemX, stemTop + 6, stemX, stemTop + 17)
}

add(icons, {
  id: 'music-stand',
  name: 'Music stand',
  scale: 'span',
  chairUnits: 0,
  shoulderUnits: 0,
  spanUnits: 20,
  spanFeet: 20 / 12,
  baseRotation: 0,
  draw(c) {
    desk(c, 20, 7.2, true)
    return [0, 3.6]
  },
})

add(icons, {
  id: 'conductor-stand',
  name: 'Conductor stand',
  scale: 'span',
  chairUnits: 0,
  shoulderUnits: 0,
  spanUnits: 30,
  spanFeet: 30 / 12,
  baseRotation: 0,
  draw(c) {
    desk(c, 30, 9, true)
    return [0, 4.5]
  },
})

add(icons, {
  id: 'podium',
  name: 'Podium',
  scale: 'span',
  chairUnits: 0,
  shoulderUnits: 0,
  spanUnits: 36,
  spanFeet: 3,
  baseRotation: 0,
  draw(c) {
    c.rect(-18, -21, 36, 42, 1)
    c.rect(-15, -18, 30, 36, 0.6)
    c.line(-15, -16, 15, -16)
    c.line(-15, -16, -15, 12)
    c.line(15, -16, 15, 12)
    return [0, 0]
  },
})

add(icons, {
  id: 'conductor-unit',
  name: 'Conductor',
  scale: 'shoulder',
  chairUnits: 0,
  shoulderUnits: SHOULDER,
  spanUnits: SHOULDER,
  spanFeet: (SHOULDER / CHAIR_W) * 2,
  baseRotation: 180,
  draw(c) {
    c.rect(-18, 4, 36, 44, 1)
    c.rect(-15, 7, 30, 38, 0.6)
    c.line(-15, 9, 15, 9)
    c.line(-15, 9, -15, 36)
    c.line(15, 9, 15, 36)
    standing(c, 0, 12)
    c.path('M -8 12 Q -18 0 -14 -14', [
      [-8, 12],
      [-18, 0],
      [-14, -14],
    ])
    c.path('M 8 12 Q 20 2 15 -16', [
      [8, 12],
      [20, 2],
      [15, -16],
    ])
    c.line(15, -16, 24, -28)
    desk(c, 30, 8.5, false, 0, -46)
    return [0, 16]
  },
})

add(icons, {
  id: 'harp',
  name: 'Harp',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'pony')
    armsDown(c, 0, 0)
    c.path('M -6 -4 C -20 -8 -34 10 -30 36 C -28 48 -16 52 -8 40', [
      [-6, -4],
      [-34, 10],
      [-30, 36],
      [-8, 40],
    ])
    c.path('M -8 0 C -16 8 -18 28 -10 40', [
      [-8, 0],
      [-18, 20],
      [-10, 40],
    ])
    for (const t of [0.15, 0.32, 0.5, 0.68, 0.84]) {
      const y = -2 + t * 40
      c.line(-8 - t * 6, y, -28 + t * 10, y + 4)
    }
    c.circle(-12, 44, 1.2)
    c.circle(-18, 46, 1.2)
    c.circle(-24, 44, 1.2)
    return [0, 0]
  },
})

add(icons, {
  id: 'piano',
  name: 'Concert grand',
  scale: 'shoulder',
  chairUnits: 0,
  shoulderUnits: SHOULDER,
  spanUnits: SHOULDER,
  spanFeet: (SHOULDER / CHAIR_W) * 2,
  baseRotation: 0,
  draw(c) {
    standing(c, 0, 0)
    c.rect(-16, -8, 32, 11, 1)
    c.rect(-29, -16, 58, 6, 0.4)
    c.line(-22, -14, 22, -14)
    for (let i = -20; i <= 20; i += 4) c.line(i, -15.6, i, -10.8)
    c.path('M -29 -16 L -36 -70 Q -18 -124 4 -128 Q 26 -116 29 -60 L 29 -16', [
      [-29, -16],
      [-36, -70],
      [-18, -124],
      [4, -128],
      [26, -116],
      [29, -60],
      [29, -16],
    ])
    c.path('M -20 -20 Q -22 -80 2 -116', [
      [-20, -20],
      [-22, -80],
      [2, -116],
    ])
    c.line(-4, -22, 10, -110)
    return [0, 0]
  },
})

add(icons, {
  id: 'celeste',
  name: 'Celeste',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    c.rect(-26, 16, 52, 22, 1)
    c.rect(-22, 18, 44, 5, 0.3)
    for (let i = -18; i <= 18; i += 4) c.line(i, 18.4, i, 22.4)
    c.line(-20, 26, 20, 26)
    return [0, 0]
  },
})

add(icons, {
  id: 'timpani',
  name: 'Timpani',
  scale: 'shoulder',
  chairUnits: 0,
  shoulderUnits: SHOULDER,
  spanUnits: SHOULDER,
  spanFeet: (SHOULDER / CHAIR_W) * 2,
  baseRotation: 0,
  draw(c) {
    standing(c, 0, 0)
    c.path('M -6 2 Q -14 8 -8 14', [
      [-6, 2],
      [-14, 8],
      [-8, 14],
    ])
    c.path('M 6 2 Q 14 8 8 14', [
      [6, 2],
      [14, 8],
      [8, 14],
    ])
    const bowls = [
      [-34, 10, 16],
      [-16, 28, 14.5],
      [12, 30, 13],
      [34, 12, 11.5],
    ]
    for (const [x, y, r] of bowls) {
      c.circle(x, y, r)
      c.circle(x, y, r - 2.2)
    }
    return [0, 4]
  },
})

add(icons, {
  id: 'snare-drum',
  name: 'Snare drum',
  scale: 'shoulder',
  chairUnits: 0,
  shoulderUnits: SHOULDER,
  spanUnits: SHOULDER,
  spanFeet: (SHOULDER / CHAIR_W) * 2,
  baseRotation: 0,
  draw(c) {
    standing(c, 0, 0)
    c.circle(-14, 16, 7)
    c.circle(-14, 16, 5)
    c.line(-14, 23, -18, 34)
    c.line(-14, 23, -8, 34)
    c.line(-14, 23, -14, 34)
    c.line(-8, 4, -12, 12)
    c.line(6, 6, -4, 14)
    return [0, 4]
  },
})

add(icons, {
  id: 'bass-drum',
  name: 'Bass drum',
  scale: 'shoulder',
  chairUnits: 0,
  shoulderUnits: SHOULDER,
  spanUnits: SHOULDER,
  spanFeet: (SHOULDER / CHAIR_W) * 2,
  baseRotation: 0,
  draw(c) {
    standing(c, 0, 0)
    c.circle(0, 28, 18)
    c.circle(0, 28, 15)
    c.line(-4, 10, -2, 16)
    c.line(8, 8, 6, 18)
    return [0, 4]
  },
})

add(icons, {
  id: 'cymbals',
  name: 'Cymbals',
  scale: 'shoulder',
  chairUnits: 0,
  shoulderUnits: SHOULDER,
  spanUnits: SHOULDER,
  spanFeet: (SHOULDER / CHAIR_W) * 2,
  baseRotation: 0,
  draw(c) {
    standing(c, 0, 0)
    c.circle(-7, 14, 8)
    c.circle(7, 16, 8)
    c.line(-12, 4, -10, 10)
    c.line(12, 4, 10, 12)
    return [0, 4]
  },
})

add(icons, {
  id: 'marimba',
  name: 'Marimba',
  scale: 'shoulder',
  chairUnits: 0,
  shoulderUnits: SHOULDER,
  spanUnits: SHOULDER,
  spanFeet: (SHOULDER / CHAIR_W) * 2,
  baseRotation: 0,
  draw(c) {
    standing(c, 0, 0)
    c.rect(-46, 14, 92, 16, 0.8)
    for (let x = -42; x <= 42; x += 4.2) {
      const h = 10 + (Math.abs(x) < 20 ? 2 : 0)
      c.line(x, 16, x, 16 + h)
    }
    c.line(-40, 32, 40, 32)
    for (const x of [-30, -10, 10, 30]) c.line(x, 32, x, 42)
    c.line(-10, 6, -16, 16)
    c.line(10, 6, 16, 16)
    return [0, 4]
  },
})

add(icons, {
  id: 'generic',
  name: 'Player',
  scale: 'chair',
  chairUnits: CHAIR_W,
  shoulderUnits: SHOULDER,
  spanUnits: CHAIR_W,
  spanFeet: 2,
  baseRotation: 0,
  draw(c) {
    seated(c, 0, 0, 'short')
    armsDown(c, 0, 0)
    return [0, 0]
  },
})

const manifestIcons = {}
for (const icon of icons) {
  writeFileSync(join(outDir, `${icon.id}.svg`), icon.svg)
  manifestIcons[icon.id] = {
    id: icon.id,
    name: icon.name,
    viewBox: `0 0 ${n(icon.vbW)} ${n(icon.vbH)}`,
    vbW: n(icon.vbW),
    vbH: n(icon.vbH),
    anchorX: n(icon.anchorX),
    anchorY: n(icon.anchorY),
    scale: icon.scale,
    chairUnits: icon.chairUnits,
    shoulderUnits: icon.shoulderUnits,
    spanUnits: icon.spanUnits,
    spanFeet: Math.round(icon.spanFeet * 10000) / 10000,
    baseRotation: icon.baseRotation,
  }
}

const manifestTs = `/* Generated by scripts/draw-icons.mjs. Measurements are in SVG units (inches). */
export interface IconMeta {
  id: string
  name: string
  viewBox: string
  vbW: number
  vbH: number
  anchorX: number
  anchorY: number
  scale: 'chair' | 'shoulder' | 'span'
  chairUnits: number
  shoulderUnits: number
  spanUnits: number
  spanFeet: number
  baseRotation: number
}

export const CHAIR_FEET = 2
export const REFERENCE_ID = 'violin'

export const ICON_META: Record<string, IconMeta> = ${JSON.stringify(manifestIcons, null, 2)}
`

writeFileSync(join(root, 'src/icons/manifest.ts'), manifestTs)

function feetPerUnit(meta) {
  return meta.spanFeet / meta.spanUnits
}

const PX = 34
const sheetIcons = icons
const margin = 48
const headerH = 140
const maxRow = 2400
const labelBand = 44
const rowGap = 28
const rows = []
let row = []
let rowW = 0
for (const icon of sheetIcons) {
  const fpu = feetPerUnit(manifestIcons[icon.id])
  const w = icon.vbW * fpu * PX
  const h = icon.vbH * fpu * PX
  const cellW = w + 48
  if (row.length && rowW + cellW > maxRow - margin * 2) {
    rows.push(row)
    row = []
    rowW = 0
  }
  row.push({ icon, fpu, w, h, cellW })
  rowW += cellW
}
if (row.length) rows.push(row)

let y = headerH
const cells = []
for (const items of rows) {
  const metrics = items.map((item) => {
    const pxPerUnit = PX * item.fpu
    const above = item.icon.anchorY * pxPerUnit
    const below = (item.icon.vbH - item.icon.anchorY) * pxPerUnit
    return { above, below }
  })
  const maxAbove = Math.max(...metrics.map((m) => m.above))
  const maxBelow = Math.max(...metrics.map((m) => m.below))
  const maxH = maxAbove + maxBelow
  let x = margin
  items.forEach((item, i) => {
    cells.push({ ...item, x, y, maxH, maxAbove, above: metrics[i].above })
    x += item.cellW
  })
  y += maxH + labelBand + rowGap
}
const sheetW = maxRow
const sheetH = y + margin

const cellSvg = cells
  .map(({ icon, fpu, w, h, cellW, maxH, maxAbove, x: cx, y: cy }) => {
    const pxPerUnit = PX * fpu
    const anchorPxX = icon.anchorX * pxPerUnit
    const anchorPxY = icon.anchorY * pxPerUnit
    const originX = cx + (cellW - w) / 2
    const originY = cy + maxAbove - anchorPxY
    const lines = []
    const minGX = Math.floor(-anchorPxX / PX) - 1
    const maxGX = Math.ceil((w - anchorPxX) / PX) + 1
    const minGY = Math.floor(-anchorPxY / PX) - 1
    const maxGY = Math.ceil((h - anchorPxY) / PX) + 1
    for (let g = minGX; g <= maxGX; g++) {
      const gx = originX + anchorPxX + g * PX
      lines.push(
        `<line x1="${n(gx)}" y1="${n(originY + anchorPxY + minGY * PX)}" x2="${n(gx)}" y2="${n(originY + anchorPxY + maxGY * PX)}" stroke="#e4d9c8" stroke-width="1"/>`,
      )
    }
    for (let g = minGY; g <= maxGY; g++) {
      const gy = originY + anchorPxY + g * PX
      lines.push(
        `<line x1="${n(originX + anchorPxX + minGX * PX)}" y1="${n(gy)}" x2="${n(originX + anchorPxX + maxGX * PX)}" y2="${n(gy)}" stroke="#e4d9c8" stroke-width="1"/>`,
      )
    }
    const inner = icon.svg
      .replace(/<\?xml[^>]*>/, '')
      .replace(/<svg[^>]*>/, '')
      .replace(/<\/svg>\s*$/, '')
    const note = icon.chairUnits
      ? 'chair 2 ft'
      : icon.scale === 'shoulder'
        ? 'shoulders match violin'
        : `span ${n(icon.spanFeet * 12)} in`
    const labelY = cy + maxH + 18
    return `<g>
      <rect x="${n(cx)}" y="${n(cy)}" width="${n(cellW - 8)}" height="${n(maxH + labelBand)}" fill="#fbf7f1"/>
      ${lines.join('')}
      <g fill="none" stroke="#161616" stroke-width="${STROKE}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${n(originX)} ${n(originY)}) scale(${n(pxPerUnit)})">
        ${inner}
      </g>
      <text x="${n(cx + cellW / 2)}" y="${n(labelY)}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="15" fill="#1c1915">${icon.name}</text>
      <text x="${n(cx + cellW / 2)}" y="${n(labelY + 16)}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="11" fill="#6b6258">${note}</text>
    </g>`
  })
  .join('\n')

const sheet = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}" height="${sheetH}" viewBox="0 0 ${sheetW} ${sheetH}">
  <rect width="100%" height="100%" fill="#fbf7f1"/>
  <text x="36" y="42" font-family="Georgia, serif" font-size="28" fill="#1c1915">Icon scale check</text>
  <text x="36" y="68" font-family="Georgia, serif" font-size="15" fill="#4a433c">Nashville Music Scoring · same real-world scale · grid is 1 ft · violinist is the reference</text>
  <text x="36" y="90" font-family="Georgia, serif" font-size="13" fill="#6b6258">Chairs are exactly 2 ft wide (two grid squares). Standing players match that shoulder width. Instruments stay at natural size. Spacing zones are separate and are not drawn here.</text>
  <line x1="36" y1="108" x2="${36 + 2 * PX}" y2="108" stroke="#8d5a32" stroke-width="2"/>
  <text x="${36 + PX}" y="104" text-anchor="middle" font-family="Georgia, serif" font-size="11" fill="#8d5a32">2 ft</text>
  ${cellSvg}
</svg>
`
writeFileSync(join(root, 'public/icon-contact-sheet.svg'), sheet)
writeFileSync('/tmp/icon-contact-sheet.svg', sheet)
console.log(`icons ${icons.length}`)
console.log(`sheet ${sheetW} x ${sheetH}`)
for (const icon of icons) {
  const fpu = feetPerUnit(manifestIcons[icon.id])
  const chairFt = icon.chairUnits ? (icon.chairUnits * fpu).toFixed(3) : '—'
  const shFt = icon.shoulderUnits ? (icon.shoulderUnits * fpu).toFixed(3) : '—'
  console.log(
    `${icon.id.padEnd(18)} scale=${icon.scale.padEnd(9)} chairFt=${chairFt} shoulderFt=${shFt} size=${(icon.vbW * fpu).toFixed(2)}×${(icon.vbH * fpu).toFixed(2)} ft`,
  )
}
