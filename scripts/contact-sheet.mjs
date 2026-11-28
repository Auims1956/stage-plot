import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire('/tmp/rv/package.json')
const { Resvg } = require('@resvg/resvg-js')
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const manifest = readFileSync(join(root, 'src/icons/manifest.ts'), 'utf8')
const json = manifest.slice(manifest.indexOf('{', manifest.indexOf('ICON_META')))
const icons = JSON.parse(json.slice(0, json.lastIndexOf('}') + 1))
const order = [
  'violin', 'violin-female', 'viola', 'cello', 'string-bass',
  'flute', 'oboe', 'clarinet', 'bass-clarinet', 'bassoon', 'contrabassoon',
  'horn', 'trumpet', 'trombone', 'tuba',
  'harp', 'piano', 'celeste', 'timpani',
  'snare-drum', 'bass-drum', 'cymbals', 'marimba',
  'generic', 'music-stand', 'conductor-stand', 'podium', 'conductor',
]
const PX = 28
const cellPad = 28
const labelH = 36
const margin = 36
const header = 118
const maxW = 2800

function sizeOf(meta) {
  const fpu = meta.spanFeet / meta.spanUnits
  return { w: meta.vbW * fpu * PX, h: meta.vbH * fpu * PX, fpu, ax: meta.anchorX * fpu * PX, ay: meta.anchorY * fpu * PX }
}

const placed = []
let x = margin
let y = header
let rowH = 0
for (const id of order) {
  const meta = icons[id]
  const size = sizeOf(meta)
  const cellW = Math.max(size.w, 120) + cellPad
  const cellH = size.h + labelH + 8
  if (x + cellW > maxW && placed.length) {
    x = margin
    y += rowH + 16
    rowH = 0
  }
  placed.push({ id, meta, ...size, cellW, cellH, x, y })
  x += cellW
  rowH = Math.max(rowH, cellH)
}
const sheetW = maxW
const sheetH = y + rowH + margin

const chunks = []
for (const item of placed) {
  const svg = readFileSync(join(root, 'src/icons/assets', `${item.id}.svg`))
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: Math.max(1, Math.round(item.w)) } }).render().asPng()
  const href = `data:image/png;base64,${Buffer.from(png).toString('base64')}`
  const ox = item.x + (item.cellW - item.w) / 2
  const oy = item.y + 4
  const lines = []
  const step = 2 * PX
  for (let gx = ox + item.ax; gx > item.x; gx -= step) {
    lines.push(`<line x1="${gx}" y1="${item.y}" x2="${gx}" y2="${item.y + item.h + 8}" stroke="#e4d7c6" stroke-width="1"/>`)
  }
  for (let gx = ox + item.ax + step; gx < item.x + item.cellW; gx += step) {
    lines.push(`<line x1="${gx}" y1="${item.y}" x2="${gx}" y2="${item.y + item.h + 8}" stroke="#e4d7c6" stroke-width="1"/>`)
  }
  for (let gy = oy + item.ay; gy > item.y; gy -= step) {
    lines.push(`<line x1="${item.x}" y1="${gy}" x2="${item.x + item.cellW}" y2="${gy}" stroke="#e4d7c6" stroke-width="1"/>`)
  }
  for (let gy = oy + item.ay + step; gy < item.y + item.h + 12; gy += step) {
    lines.push(`<line x1="${item.x}" y1="${gy}" x2="${item.x + item.cellW}" y2="${gy}" stroke="#e4d7c6" stroke-width="1"/>`)
  }
  const note = item.meta.scale === 'chair' ? 'chair 2 ft' : item.meta.scale === 'shoulder' ? 'shoulders match' : 'measured span'
  chunks.push(`<g>${lines.join('')}
    <image href="${href}" x="${ox}" y="${oy}" width="${item.w}" height="${item.h}"/>
    <text x="${item.x + item.cellW / 2}" y="${oy + item.h + 18}" text-anchor="middle" font-family="Georgia, serif" font-size="14" fill="#1c1915">${item.meta.name}</text>
    <text x="${item.x + item.cellW / 2}" y="${oy + item.h + 34}" text-anchor="middle" font-family="Georgia, serif" font-size="11" fill="#6b6258">${item.id} · ${note}</text>
  </g>`)
}

const sheet = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}" height="${sheetH}" viewBox="0 0 ${sheetW} ${sheetH}">
  <rect width="100%" height="100%" fill="#fbf7f1"/>
  <text x="36" y="40" font-family="Georgia, serif" font-size="28" fill="#1c1915">Icon scale check</text>
  <text x="36" y="66" font-family="Georgia, serif" font-size="15" fill="#4a433c">Nashville Music Scoring · grid is 2 ft · chairs are exactly 2 ft wide · violinist is the reference</text>
  <text x="36" y="90" font-family="Georgia, serif" font-size="13" fill="#6b6258">Standing players match the violinist’s shoulder width. Spacing zones are separate and are not drawn.</text>
  <line x1="36" y1="108" x2="${36 + 2 * PX}" y2="108" stroke="#8d5a32" stroke-width="3"/>
  <text x="${36 + PX}" y="104" text-anchor="middle" font-family="Georgia, serif" font-size="12" fill="#8d5a32">2 ft</text>
  ${chunks.join('\n')}
</svg>`
const png = new Resvg(sheet, { fitTo: { mode: 'width', value: sheetW } }).render().asPng()
writeFileSync('/tmp/icon_contact_sheet.png', png)
writeFileSync(join(root, 'public/icon-contact-sheet.svg'), sheet)
console.log('sheet', sheetW, sheetH, 'png', png.length)
