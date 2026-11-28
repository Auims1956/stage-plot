import { TITLE_BLOCK_LINE } from '../brand'
import { deskParts, isDesk } from '../desks'
import { iconBox, iconDataUrl, iconMeta, resolveIconId } from '../icons/library'
import {
  axes,
  blockZone,
  rotateHandle,
  rowZone,
  specOf,
  stageFrame,
  stagePolygon,
  toLocal,
  type Frame,
} from '../geometry'
import { sharedStandPose, standGroups } from '../model'
import type { Placement, Plot, Warning } from '../types'

function polyPath(stage: Plot['stage'], frame: Frame): string {
  const pts = stagePolygon(stage).map((p) => toLocal(frame, p.x, p.y))
  if (stage.shape === 'curved' && pts.length === 5) {
    const [a, b, c, d, e] = pts
    return `M ${a.x} ${a.y} L ${b.x} ${b.y} L ${c.x} ${c.y} Q ${d.x} ${d.y} ${e.x} ${e.y} Z`
  }
  return `${pts.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ')} Z`
}

function Figure({
  id,
  x,
  y,
  rotation,
  frame,
}: {
  id: string
  x: number
  y: number
  rotation: number
  frame: Frame
}) {
  const meta = iconMeta(id)
  const href = iconDataUrl(id)
  if (!meta || !href) return null
  const box = iconBox(meta)
  const loc = toLocal(frame, x, y)
  return (
    <g transform={`translate(${loc.x} ${loc.y}) rotate(${rotation + meta.baseRotation})`}>
      <image
        href={href}
        x={-box.ax}
        y={-box.ay}
        width={box.w}
        height={box.h}
      />
    </g>
  )
}

export function PlotContent({
  plot,
  showSpacing,
  showLabels,
  selected,
  warnings,
}: {
  plot: Plot
  showSpacing: boolean
  showLabels: boolean
  selected: string[]
  warnings: Warning[]
}) {
  const frame = stageFrame(plot.stage)
  const grid = plot.stage.grid > 0 ? plot.stage.grid : 1
  const path = polyPath(plot.stage, frame)
  const warn = new Map(warnings.map((w) => [w.id, w.level]))
  const selectedSet = new Set(selected)
  const ticks: { x1: number; y1: number; x2: number; y2: number; label?: string }[] = []
  for (let wx = Math.ceil(frame.minX / grid) * grid; wx <= frame.maxX + 0.01; wx += grid) {
    const lx = toLocal(frame, wx, frame.minY).x
    const along = wx - frame.minX
    const show = onGridMark(along, 10) || Math.abs(along) < 0.01 || Math.abs(wx - frame.maxX) < 0.01
    if (!show && !onGridMark(along, 5)) continue
    ticks.push({
      x1: lx,
      y1: frame.height + 0.15,
      x2: lx,
      y2: frame.height + (show ? 0.55 : 0.35),
      label: show ? formatLen(wx - frame.minX, plot.stage.units) : undefined,
    })
  }
  for (let wy = Math.ceil(frame.minY / grid) * grid; wy <= frame.maxY + 0.01; wy += grid) {
    const ly = toLocal(frame, frame.minX, wy).y
    const along = wy - frame.minY
    const show = onGridMark(along, 10) || Math.abs(along) < 0.01 || Math.abs(wy - frame.maxY) < 0.01
    if (!show && !onGridMark(along, 5)) continue
    ticks.push({
      x1: -0.15,
      y1: ly,
      x2: show ? -0.55 : -0.35,
      y2: ly,
      label: show ? formatLen(wy - frame.minY, plot.stage.units) : undefined,
    })
  }

  return (
    <g className="plot-content">
      <defs>
        <clipPath id="stage-clip">
          <path d={path} />
        </clipPath>
      </defs>
      <path d={path} fill="#fbfaf6" stroke="#1c1915" strokeWidth={0.06} />
      {plot.stage.showGrid && (
        <g clipPath="url(#stage-clip)">
          {Array.from({ length: Math.floor(frame.width / grid) + 2 }, (_, i) => {
            const wx = frame.minX + i * grid
            const x = wx - frame.minX
            const ink = gridInk(x)
            return <line key={`vx${i}`} x1={x} y1={0} x2={x} y2={frame.height} stroke={ink.color} strokeOpacity={ink.opacity} strokeWidth={ink.width} />
          })}
          {Array.from({ length: Math.floor(frame.height / grid) + 2 }, (_, i) => {
            const y = i * grid
            const ink = gridInk(y)
            return <line key={`hy${i}`} x1={0} y1={y} x2={frame.width} y2={y} stroke={ink.color} strokeOpacity={ink.opacity} strokeWidth={ink.width} />
          })}
        </g>
      )}
      {plot.stage.risers.map((riser) => {
        const a = toLocal(frame, riser.x, riser.y + riser.d)
        const b = toLocal(frame, riser.x + riser.w, riser.y)
        return (
          <g key={riser.id}>
            <rect
              x={a.x}
              y={a.y}
              width={riser.w}
              height={b.y - a.y}
              fill="rgba(141,90,50,0.06)"
              stroke="#8d5a32"
              strokeOpacity={0.45}
              strokeWidth={0.03}
              strokeDasharray="0.18 0.14"
            />
            <line
              x1={a.x}
              y1={b.y}
              x2={a.x + riser.w}
              y2={b.y}
              stroke="#1c1915"
              strokeWidth={0.05}
              strokeDasharray="0.22 0.16"
            />
            <text x={a.x + 0.4} y={a.y + 1.1} fontSize={0.7} fill="#6b6258" fontFamily="Georgia, serif">
              {riser.name} · {riser.heightIn} in
            </text>
          </g>
        )
      })}
      {showSpacing &&
        plot.placements.map((p) => {
          const spec = specOf(plot.specs, p.instrumentId)
          if (spec.spaceMode === 'none') return null
          const zone = spec.spaceMode === 'block' ? blockZone(p, spec) : rowZone(spec)
          const loc = toLocal(frame, p.x, p.y)
          return (
            <g key={`z${p.id}`} transform={`translate(${loc.x} ${loc.y}) rotate(${p.rotation})`}>
              <rect
                x={zone.x}
                y={zone.y}
                width={zone.w}
                height={zone.h}
                fill="rgba(36,78,112,0.06)"
                stroke="rgba(36,78,112,0.55)"
                strokeWidth={0.03}
                strokeDasharray="0.16 0.12"
              />
              {spec.bellBack > 0 && (
                <rect
                  x={-(0.2 + spec.bellRight)}
                  y={-(0.2 + spec.bellBack)}
                  width={spec.bellRight}
                  height={spec.bellBack}
                  fill="rgba(180,110,40,0.16)"
                  stroke="#a16207"
                  strokeWidth={0.03}
                  strokeDasharray="0.12 0.1"
                />
              )}
              {spec.slideFront > 0 && (
                <rect
                  x={-0.55}
                  y={0.85}
                  width={1.1}
                  height={Math.max(0.4, spec.slideFront - 0.85)}
                  fill="rgba(180,110,40,0.16)"
                  stroke="#a16207"
                  strokeWidth={0.03}
                  strokeDasharray="0.12 0.1"
                />
              )}
            </g>
          )
        })}
      {soloAndSharedStands(plot).map((stand) => (
        <Figure key={stand.key} id="music-stand" x={stand.x} y={stand.y} rotation={stand.rotation} frame={frame} />
      ))}
      {plot.placements.map((p) => (
        <g key={p.id}>
          {p.instrumentId === 'percussion-area' ? (
            <PercussionArea placement={p} frame={frame} />
          ) : p.instrumentId === 'conductor-unit' ? (
            <ConductorUnit x={p.x} y={p.y} rotation={p.rotation} frame={frame} />
          ) : isDesk(p.instrumentId) ? (
            <DeskUnit placement={p} specs={plot.specs} frame={frame} />
          ) : (
            <Figure id={resolveIconId(p.instrumentId, p.figure)} x={p.x} y={p.y} rotation={p.rotation} frame={frame} />
          )}
          {(selectedSet.has(p.id) || warn.has(p.id)) && (
            <SelectionChrome
              placement={p}
              specs={plot.specs}
              frame={frame}
              level={warn.get(p.id)}
              selected={selectedSet.has(p.id)}
            />
          )}
        </g>
      ))}
      {showLabels &&
        plot.labels.map((label) => {
          const loc = toLocal(frame, label.x, label.y)
          return (
            <text
              key={label.id}
              x={loc.x}
              y={loc.y}
              textAnchor={label.align ?? 'middle'}
              fontFamily="Georgia, serif"
              fontSize={1.05}
              fill="#1c1915"
              style={{ letterSpacing: '0.04em' }}
            >
              {label.text}
            </text>
          )
        })}
      <g stroke="#1c1915" strokeWidth={0.025} fill="#1c1915">
        {ticks.map((tick, i) => (
          <g key={i}>
            <line x1={tick.x1} y1={tick.y1} x2={tick.x2} y2={tick.y2} />
            {tick.label && tick.y1 > frame.height ? (
              <text x={tick.x1} y={tick.y2 + 0.85} textAnchor="middle" fontSize={0.55} stroke="none" fontFamily="Georgia, serif">
                {tick.label}
              </text>
            ) : null}
            {tick.label && tick.x1 < 0 ? (
              <text
                x={tick.x2 - 0.25}
                y={tick.y1 + 0.2}
                textAnchor="end"
                fontSize={0.55}
                stroke="none"
                fontFamily="Georgia, serif"
              >
                {tick.label}
              </text>
            ) : null}
          </g>
        ))}
      </g>
      <text
        x={frame.width / 2}
        y={frame.height + 2.15}
        textAnchor="middle"
        fontFamily="Georgia, serif"
        fontSize={0.8}
        fill="#1c1915"
      >
        {formatLen(frame.width, plot.stage.units)} wide
      </text>
      <text
        x={-1.15}
        y={frame.height / 2}
        textAnchor="middle"
        fontFamily="Georgia, serif"
        fontSize={0.8}
        fill="#1c1915"
        transform={`rotate(-90 ${-1.15} ${frame.height / 2})`}
      >
        {formatLen(frame.height, plot.stage.units)} deep
      </text>
      <text
        x={frame.width / 2}
        y={frame.height + 3.15}
        textAnchor="middle"
        fontFamily="Georgia, serif"
        fontSize={0.7}
        fill="#8d5a32"
        style={{ letterSpacing: '0.18em' }}
      >
        AUDIENCE
      </text>
      <TitleStrip plot={plot} frame={frame} />
    </g>
  )
}

function TitleStrip({ plot, frame }: { plot: Plot; frame: Frame }) {
  const y = frame.height + 4.1
  return (
    <g fontFamily="Georgia, serif" fill="#1c1915">
      <text x={0} y={y} fontSize={0.85} style={{ letterSpacing: '0.12em' }}>
        {TITLE_BLOCK_LINE}
      </text>
      <text x={0} y={y + 1.05} fontSize={0.62} fill="#4a433c">
        {plot.title.project || 'Untitled session'}
        {plot.title.studio ? `  ·  ${plot.title.studio}` : ''}
        {plot.title.date ? `  ·  ${plot.title.date}` : ''}
      </text>
      <text x={frame.width} y={y + 1.05} textAnchor="end" fontSize={0.58} fill="#6b6258">
        Grid {formatLen(plot.stage.grid, plot.stage.units)}
      </text>
    </g>
  )
}

function DeskUnit({
  placement,
  specs,
  frame,
}: {
  placement: Placement
  specs: Plot['specs']
  frame: Frame
}) {
  const parts = deskParts(placement, specs)
  if (!parts) return null
  return (
    <g>
      <Figure id={parts.player} x={parts.left.x} y={parts.left.y} rotation={parts.rotation} frame={frame} />
      <Figure id={parts.player} x={parts.right.x} y={parts.right.y} rotation={parts.rotation} frame={frame} />
      <Figure id="music-stand" x={parts.stand.x} y={parts.stand.y} rotation={parts.rotation} frame={frame} />
    </g>
  )
}

function ConductorUnit({ x, y, rotation, frame }: { x: number; y: number; rotation: number; frame: Frame }) {
  const meta = iconMeta('conductor')
  const href = iconDataUrl('conductor')
  if (!meta || !href) return null
  const box = iconBox(meta)
  const loc = toLocal(frame, x, y)
  return (
    <g transform={`translate(${loc.x} ${loc.y}) rotate(${rotation + meta.baseRotation})`}>
      <image href={href} x={-box.ax} y={-box.ay} width={box.w} height={box.h} />
    </g>
  )
}

function PercussionArea({ placement, frame }: { placement: Placement; frame: Frame }) {
  const specW = placement.w ?? 18
  const specD = placement.d ?? 12.5
  const loc = toLocal(frame, placement.x, placement.y)
  return (
    <g transform={`translate(${loc.x} ${loc.y}) rotate(${placement.rotation})`}>
      <rect
        x={-specW / 2}
        y={-specD / 2}
        width={specW}
        height={specD}
        fill="rgba(141,90,50,0.04)"
        stroke="#6b6258"
        strokeDasharray="0.25 0.18"
        strokeWidth={0.04}
      />
      <text y={0.3} textAnchor="middle" fontSize={0.8} fill="#6b6258" fontFamily="Georgia, serif">
        PERCUSSION
      </text>
    </g>
  )
}

function SelectionChrome({
  placement,
  specs,
  frame,
  level,
  selected,
}: {
  placement: Placement
  specs: Plot['specs']
  frame: Frame
  level?: 'amber' | 'red'
  selected: boolean
}) {
  const color = level === 'red' ? '#b91c1c' : level === 'amber' ? '#c2410c' : '#8d5a32'
  const handle = rotateHandle(placement, specs)
  const hloc = toLocal(frame, handle.x, handle.y)
  const anchor = toLocal(frame, placement.x, placement.y)
  const parts = deskParts(placement, specs)
  const marks = parts
    ? [
        { id: parts.player, x: parts.left.x, y: parts.left.y },
        { id: parts.player, x: parts.right.x, y: parts.right.y },
        { id: 'music-stand', x: parts.stand.x, y: parts.stand.y },
      ]
    : [
        {
          id:
            placement.instrumentId === 'conductor-unit'
              ? 'conductor'
              : resolveIconId(placement.instrumentId, placement.figure),
          x: placement.x,
          y: placement.y,
        },
      ]
  return (
    <g>
      {marks.map((mark, index) => {
        const meta = iconMeta(mark.id)
        const box = meta ? iconBox(meta) : { w: 2, h: 3, ax: 1, ay: 1 }
        const loc = toLocal(frame, mark.x, mark.y)
        const spin = placement.rotation + (meta?.baseRotation ?? 0)
        return (
          <g key={index} transform={`translate(${loc.x} ${loc.y}) rotate(${spin})`}>
            <rect
              x={-box.ax - 0.12}
              y={-box.ay - 0.12}
              width={box.w + 0.24}
              height={box.h + 0.24}
              fill="none"
              stroke={color}
              strokeWidth={selected ? 0.045 : 0.06}
              strokeDasharray={selected ? '0.18 0.12' : undefined}
            />
          </g>
        )
      })}
      {selected && placement.instrumentId !== 'percussion-area' && (
        <g>
          <line x1={anchor.x} y1={anchor.y} x2={hloc.x} y2={hloc.y} stroke={color} strokeWidth={0.03} />
          <circle cx={hloc.x} cy={hloc.y} r={0.28} fill="#fbfaf6" stroke={color} strokeWidth={0.05} />
        </g>
      )}
    </g>
  )
}

function soloAndSharedStands(plot: Plot): { key: string; x: number; y: number; rotation: number }[] {
  const out: { key: string; x: number; y: number; rotation: number }[] = []
  const groups = standGroups(plot.placements)
  for (const [id, players] of groups) {
    if (players.length < 2) continue
    const distance =
      players.reduce((s, p) => s + specOf(plot.specs, p.instrumentId).standDistance, 0) / players.length
    const pose = sharedStandPose(players, distance || 1.7)
    out.push({ key: `stand-${id}`, ...pose })
  }
  for (const p of plot.placements) {
    const spec = specOf(plot.specs, p.instrumentId)
    if (p.noStand || !spec.usesStand) continue
    const group = p.standId ? groups.get(p.standId) : undefined
    if (group && group.length >= 2) continue
    const { front } = axes(p.rotation)
    out.push({
      key: `solo-${p.id}`,
      x: p.x + front.x * spec.standDistance,
      y: p.y + front.y * spec.standDistance,
      rotation: p.rotation,
    })
  }
  return out
}

function onGridMark(offsetFt: number, step: number): boolean {
  return Math.abs(offsetFt / step - Math.round(offsetFt / step)) < 0.04
}

/** 1 ft lines stay light. Every 5 ft is darker, and every 10 ft is the heavy rule. */
function gridInk(offsetFt: number): { color: string; opacity: number; width: number } {
  if (onGridMark(offsetFt, 10)) return { color: '#1c1915', opacity: 0.58, width: 0.042 }
  if (onGridMark(offsetFt, 5)) return { color: '#2a241e', opacity: 0.46, width: 0.028 }
  return { color: '#3f382f', opacity: 0.34, width: 0.015 }
}

function formatLen(feet: number, unit: Plot['stage']['units']): string {
  if (unit === 'm') return `${(feet * 0.3048).toFixed(2)} m`
  const rounded = Math.round(feet * 100) / 100
  return Number.isInteger(rounded) ? `${rounded} ft` : `${rounded.toFixed(1)} ft`
}

export function useFrame(plot: Plot): Frame {
  return stageFrame(plot.stage)
}
