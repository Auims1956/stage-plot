import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { jsPDF } from 'jspdf'
import { stageFrame } from './geometry'
import type { Plot } from './types'
import { PlotContent } from './components/PlotView'

export function plotSvg(plot: Plot, showSpacing: boolean): { xml: string; width: number; height: number } {
  const frame = stageFrame(plot.stage)
  const px = 16
  const marginX = 78
  const marginY = 36
  const foot = 78
  const width = Math.ceil((frame.width + 8) * px + marginX)
  const height = Math.ceil((frame.height + 8) * px + marginY + foot)
  const host = document.createElement('div')
  const root = createRoot(host)
  flushSync(() => {
    root.render(
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <rect width={width} height={height} fill="#ffffff" />
        <g transform={`translate(${88} ${marginY + 28}) scale(${px})`}>
          <PlotContent plot={plot} showSpacing={showSpacing} showLabels selected={[]} warnings={[]} />
        </g>
      </svg>,
    )
  })
  const svg = host.querySelector('svg')
  if (!svg) throw new Error('Could not draw the plot.')
  svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const xml = new XMLSerializer().serializeToString(svg)
  root.unmount()
  return { xml, width, height }
}

export function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export async function rasterize(xml: string, width: number, height: number, scale = 2): Promise<string> {
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  try {
    const image = await loadImage(url)
    const canvas = document.createElement('canvas')
    canvas.width = width * scale
    canvas.height = height * scale
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is not available.')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('Could not render the plot.'))
    image.src = url
  })
}

export async function exportPng(plot: Plot, showSpacing: boolean) {
  const drawn = plotSvg(plot, showSpacing)
  const url = await rasterize(drawn.xml, drawn.width, drawn.height, 2)
  const blob = await (await fetch(url)).blob()
  download(fileBase(plot, 'png'), blob)
}

export async function exportPdf(plot: Plot, showSpacing: boolean) {
  const drawn = plotSvg(plot, showSpacing)
  const url = await rasterize(drawn.xml, drawn.width, drawn.height, 2)
  const pageW = 1224
  const pageH = 792
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [pageW, pageH] })
  const scale = Math.min((pageW - 36) / drawn.width, (pageH - 36) / drawn.height)
  const w = drawn.width * scale
  const h = drawn.height * scale
  pdf.addImage(url, 'PNG', (pageW - w) / 2, (pageH - h) / 2, w, h)
  pdf.save(fileBase(plot, 'pdf'))
}

export function exportSvgFile(plot: Plot, showSpacing: boolean) {
  const drawn = plotSvg(plot, showSpacing)
  download(fileBase(plot, 'svg'), new Blob([drawn.xml], { type: 'image/svg+xml' }))
}

function fileBase(plot: Plot, ext: string) {
  const slug = plot.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'stage-plot'
  return `${slug}.${ext}`
}
