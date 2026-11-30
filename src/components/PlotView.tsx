import { deskParts, isDesk, playerStand } from '../desks'
import { conductorBodyFeetPerUnit, conductorFeetPerUnit, iconBox, iconDataUrl, iconMeta, resolveIconId, seatedImageBox } from '../icons/library'
import { chairDepthFeet, chairWidthFeet, familyOf, standFromChairFrontFeet } from '../spacingRules'
import {
  blockZone,
  rotateHandle,
  rowZone,
  specOf,
  stageFrame,
  stagePolygon,
  toLocal,
  type Frame,
} from '../geometry'
import type { InstrumentSpec, Placement, Plot, Warning } from '../types'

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
  selected,
  warnings,
}: {
  plot: Plot
  showSpacing: boolean
  showLabels?: boolean
  selected: string[]
  warnings: Warning[]
}) {
  const frame = stageFrame(plot.stage)
  const grid = plot.stage.grid > 0 ? plot.stage.grid : 1
  const path = polyPath(plot.stage, frame)
  const warn = new Map(warnings.map((w) => [w.id, w.level]))
  const selectedSet = new Set(selected)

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
      {plot.placements.map((p) => (
        <g key={p.id}>
          {p.instrumentId === 'percussion-area' ? (
            <PercussionArea placement={p} frame={frame} />
          ) : p.instrumentId === 'conductor-unit' ? (
            <ConductorUnit x={p.x} y={p.y} rotation={p.rotation} frame={frame} />
          ) : isDesk(p.instrumentId) ? (
            <DeskUnit placement={p} specs={plot.specs} frame={frame} />
          ) : familyOf(resolveIconId(p.instrumentId, p.figure)) ? (
            <SeatedUnit placement={p} frame={frame} />
          ) : (
            <PlayerFigure placement={p} specs={plot.specs} frame={frame} />
          )}
          {(selectedSet.has(p.id) || warn.has(p.id)) && (
            <SelectionChrome
              placement={p}
              specs={plot.specs}
              frame={frame}
              level={warn.get(p.id)}
              selected={selectedSet.has(p.id)}
              showHandle={selected.length === 1 && selectedSet.has(p.id)}
            />
          )}
        </g>
      ))}
      {plot.stage.showGrid && <StageRuler frame={frame} />}
    </g>
  )
}

/** 0, 5, 10… outside the stage border. The stage interior stays free of text. */
function StageRuler({ frame }: { frame: Frame }) {
  const across: number[] = []
  const deep: number[] = []
  for (let n = 0; n <= frame.width + 0.01; n += 5) across.push(Math.round(n))
  for (let n = 0; n <= frame.height + 0.01; n += 5) deep.push(Math.round(n))
  const label = {
    fontFamily: 'Georgia, serif',
    fontSize: 0.85,
    fill: '#3a342c',
  }
  return (
    <g className="stage-ruler">
      {across.map((n) => (
        <g key={`x${n}`}>
          <text x={n} y={-0.55} textAnchor="middle" {...label}>
            {n}
          </text>
          <text x={n} y={frame.height + 1.35} textAnchor="middle" {...label}>
            {n}
          </text>
        </g>
      ))}
      {deep.map((n) => (
        <g key={`y${n}`}>
          <text x={-0.4} y={frame.height - n + 0.28} textAnchor="end" {...label}>
            {n}
          </text>
          <text x={frame.width + 0.4} y={frame.height - n + 0.28} textAnchor="start" {...label}>
            {n}
          </text>
        </g>
      ))}
    </g>
  )
}

/** Music-stand drawing: the desk lip is viewBox y=188, the far edge of the desk is y=10. */
const STAND_LIP_Y = 188
const STAND_FAR_Y = 10
const STAND_TRAY_UNITS = STAND_LIP_Y - STAND_FAR_Y
const STAND_VB_W = 676
const STAND_VB_H = 340

function SeatedUnit({ placement, frame }: { placement: Placement; frame: Frame }) {
  const id = resolveIconId(placement.instrumentId, placement.figure)
  const loc = toLocal(frame, placement.x, placement.y)
  return (
    <g transform={`translate(${loc.x} ${loc.y}) rotate(${placement.rotation})`}>
      <ChairGlyph id={id} owner={placement.id} />
      <StandGlyph id={id} owner={placement.id} />
    </g>
  )
}

function ChairShape({ w, d }: { w: number; d: number }) {
  const back = Math.min(0.42, d * 0.22)
  return (
    <g>
      <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={0.12} fill="#fff" stroke="#111" strokeWidth={0.04} />
      <path
        d={`M ${-w / 2 + 0.1} ${-d / 2 + back} Q 0 ${-d / 2 + back - 0.16} ${w / 2 - 0.1} ${-d / 2 + back}`}
        fill="none"
        stroke="#111"
        strokeWidth={0.03}
      />
      <line x1={-w / 2 + 0.12} y1={-d / 2 + back} x2={-w / 2 + 0.12} y2={d / 2 - 0.08} stroke="#111" strokeWidth={0.025} />
      <line x1={w / 2 - 0.12} y1={-d / 2 + back} x2={w / 2 - 0.12} y2={d / 2 - 0.08} stroke="#111" strokeWidth={0.025} />
    </g>
  )
}

function ChairGlyph({ id, owner }: { id: string; owner: string }) {
  const family = familyOf(id)
  const meta = iconMeta(id)
  const href = iconDataUrl(id)
  if (!family || !meta || !href) return null
  const w = chairWidthFeet(family)
  const d = chairDepthFeet(family)
  const image = seatedImageBox(meta, w, d)
  // Winds, horns, and basses keep the violinist's size. Only the chair/stool is stretched to 24 in square.
  const square = family === 'woodwinds' || family === 'basses'
  const clipId = `player-body-${owner}-${id}`
  return (
    <g>
      <rect className="chair-outline" data-owner={owner} x={-w / 2} y={-d / 2} width={w} height={d} fill="none" stroke="none" />
      {square && <ChairShape w={w} d={d} />}
      {square && (
        <clipPath id={clipId}>
          {/* Inside the old chair, so its side rails and the backrest above the head drop out. */}
          <rect x={-0.72} y={-d / 2 + 0.46} width={1.44} height={d} />
        </clipPath>
      )}
      <image
        href={href}
        x={image.x}
        y={image.y}
        width={image.w}
        height={image.h}
        clipPath={square ? `url(#${clipId})` : undefined}
      />
    </g>
  )
}

function StandGlyph({ id, owner }: { id: string; owner: string }) {
  const family = familyOf(id)
  const href = iconDataUrl('music-stand')
  if (!family || !href) return null
  // Lip is 24 in past the chair front for strings. The desk tray then fills the next foot.
  const near = chairDepthFeet(family) / 2 + standFromChairFrontFeet(family)
  const fpuY = 1 / STAND_TRAY_UNITS
  const fpuX = 2 / STAND_VB_W
  return (
    <g className="stand-outline" data-owner={owner} transform={`translate(0 ${near})`}>
      <rect x={-1} y={0} width={2} height={1} fill="none" stroke="none" />
      <g transform="scale(1 -1)">
        <image
          href={href}
          x={-STAND_VB_W / 2 * fpuX}
          y={-STAND_LIP_Y * fpuY}
          width={STAND_VB_W * fpuX}
          height={STAND_VB_H * fpuY}
        />
      </g>
    </g>
  )
}

function PlayerFigure({
  placement,
  specs,
  frame,
}: {
  placement: Placement
  specs: InstrumentSpec[]
  frame: Frame
}) {
  const stand = playerStand(placement, specs)
  return (
    <g>
      <Figure id={resolveIconId(placement.instrumentId, placement.figure)} x={placement.x} y={placement.y} rotation={placement.rotation} frame={frame} />
      {stand && <Figure id="music-stand" x={stand.x} y={stand.y} rotation={stand.rotation} frame={frame} />}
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
  const loc = toLocal(frame, placement.x, placement.y)
  const half = parts.gap / 2
  return (
    <g transform={`translate(${loc.x} ${loc.y}) rotate(${parts.rotation})`}>
      <g transform={`translate(${half} 0)`}>
        <ChairGlyph id={parts.player} owner={placement.id} />
      </g>
      <g transform={`translate(${-half} 0)`}>
        <ChairGlyph id={parts.player} owner={placement.id} />
      </g>
      <StandGlyph id={parts.player} owner={placement.id} />
    </g>
  )
}

function ConductorUnit({ x, y, rotation, frame }: { x: number; y: number; rotation: number; frame: Frame }) {
  const meta = iconMeta('conductor')
  const href = iconDataUrl('conductor')
  if (!meta || !href) return null
  const podium = conductorFeetPerUnit()
  const body = conductorBodyFeetPerUnit()
  const loc = toLocal(frame, x, y)
  const ax = meta.anchorX
  const ay = meta.anchorY
  // ViewBox y where the podium platform starts. The person, including his feet, is scaled apart from it.
  const podiumTop = 790
  const score = { x0: 260, x1: 660, y0: 260, y1: 520 }
  const legs = { x0: 300, x1: 620, y0: 760, y1: 1420 }
  const clip = `cond-${Math.round(x * 10)}-${Math.round(y * 10)}`
  const image = (fpu: number) => (
    <image href={href} x={-ax * fpu} y={-ay * fpu} width={meta.vbW * fpu} height={meta.vbH * fpu} />
  )
  const box = (fpu: number, region: { x0: number; x1: number; y0: number; y1: number }) => (
    <rect
      x={(region.x0 - ax) * fpu}
      y={(region.y0 - ay) * fpu}
      width={(region.x1 - region.x0) * fpu}
      height={(region.y1 - region.y0) * fpu}
    />
  )
  return (
    <g transform={`translate(${loc.x} ${loc.y}) rotate(${rotation + meta.baseRotation})`}>
      <clipPath id={`${clip}-score`}>{box(podium, score)}</clipPath>
      <clipPath id={`${clip}-podium`}>
        <rect x={-30} y={(podiumTop - ay) * podium} width={60} height={30} />
      </clipPath>
      <clipPath id={`${clip}-body`}>
        <rect x={-30} y={(0 - ay) * body} width={60} height={podiumTop * body} />
        {box(body, legs)}
      </clipPath>
      <g clipPath={`url(#${clip}-score)`}>{image(podium)}</g>
      <g clipPath={`url(#${clip}-podium)`}>{image(podium)}</g>
      <g clipPath={`url(#${clip}-body)`}>{image(body)}</g>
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
    </g>
  )
}

function SelectionChrome({
  placement,
  specs,
  frame,
  level,
  selected,
  showHandle,
}: {
  placement: Placement
  specs: Plot['specs']
  frame: Frame
  level?: 'amber' | 'red'
  selected: boolean
  showHandle: boolean
}) {
  const color = selected ? '#1d4ed8' : level === 'red' ? '#b91c1c' : '#c2410c'
  const handle = rotateHandle(placement, specs)
  const hloc = toLocal(frame, handle.x, handle.y)
  const anchor = toLocal(frame, placement.x, placement.y)
  const parts = deskParts(placement, specs)
  const baked = playerStand(placement, specs)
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
        ...(baked ? [{ id: 'music-stand', x: baked.x, y: baked.y }] : []),
      ]
  return (
    <g>
      {marks.map((mark, index) => {
        const meta = iconMeta(mark.id)
        const family = familyOf(mark.id)
        if (mark.id === 'music-stand' && (parts || familyOf(resolveIconId(placement.instrumentId, placement.figure)))) return null
        const box = family
          ? { w: chairWidthFeet(family), h: chairDepthFeet(family), ax: chairWidthFeet(family) / 2, ay: chairDepthFeet(family) / 2 }
          : meta
            ? iconBox(meta)
            : { w: 2, h: 3, ax: 1, ay: 1 }
        const loc = toLocal(frame, mark.x, mark.y)
        const spin = family ? placement.rotation : placement.rotation + (meta?.baseRotation ?? 0)
        return (
          <g key={index} transform={`translate(${loc.x} ${loc.y}) rotate(${spin})`}>
            <rect
              x={-box.ax - 0.16}
              y={-box.ay - 0.16}
              width={box.w + 0.32}
              height={box.h + 0.32}
              fill={selected ? 'rgba(29,78,216,0.16)' : 'none'}
              stroke={color}
              strokeWidth={selected ? 0.11 : 0.06}
              strokeDasharray={selected ? undefined : '0.18 0.12'}
            />
          </g>
        )
      })}
      {showHandle && placement.instrumentId !== 'percussion-area' && (
        <g>
          <line x1={anchor.x} y1={anchor.y} x2={hloc.x} y2={hloc.y} stroke={color} strokeWidth={0.03} />
          <circle cx={hloc.x} cy={hloc.y} r={0.28} fill="#fbfaf6" stroke={color} strokeWidth={0.05} />
        </g>
      )}
    </g>
  )
}

function onGridMark(offsetFt: number, step: number): boolean {
  return Math.abs(offsetFt / step - Math.round(offsetFt / step)) < 0.04
}

/** 1 ft lines are visible. Every 5 ft is darker, and every 10 ft is the heavy rule. */
function gridInk(offsetFt: number): { color: string; opacity: number; width: number } {
  if (onGridMark(offsetFt, 10)) return { color: '#1c1915', opacity: 0.72, width: 0.05 }
  if (onGridMark(offsetFt, 5)) return { color: '#241f1a', opacity: 0.58, width: 0.034 }
  return { color: '#2a241e', opacity: 0.5, width: 0.022 }
}

export function useFrame(plot: Plot): Frame {
  return stageFrame(plot.stage)
}
