import { deskParts, deskPlayer, isDesk, neighborGap, RETIRED_INSTRUMENTS, rowSeparation } from './desks'
import { cloneSpecs, FACTORY_SPECS } from './factory'
import {
  conductorOf,
  facingRotation,
  iconCorners,
  meanAngle,
  axes,
  resolveSpacing,
  snap,
  specOf,
} from './geometry'
import type { InstrumentSpec, LabelItem, Placement, Plot, Riser, Stage, TitleInfo } from './types'
import { round3, today, uid } from './types'

export function blankStage(width = 52, depth = 40): Stage {
  return {
    width,
    depth,
    units: 'ft',
    shape: 'rectangle',
    frontWidth: width,
    curve: 0,
    grid: 1,
    showGrid: true,
    risers: [],
  }
}

export function blankTitle(project = 'Untitled session'): TitleInfo {
  return { project, studio: '', date: today(), notes: '' }
}

export function conductorPlacement(stage: Stage, id = uid()): Placement {
  return {
    id,
    instrumentId: 'conductor-unit',
    x: stage.width / 2,
    y: 3.2,
    rotation: 180,
    faceConductor: false,
    section: '',
    standId: null,
  }
}

export function createPlot(name: string, specs: InstrumentSpec[], stage = blankStage()): Plot {
  return {
    id: uid(),
    name,
    updatedAt: new Date().toISOString(),
    stage,
    placements: [conductorPlacement(stage)],
    labels: [],
    hiddenSections: [],
    title: blankTitle(name),
    specs: cloneSpecs(specs),
    conductorCentered: true,
  }
}

export function applyFacing(plot: Plot): Plot {
  const conductor = conductorOf(plot.placements)
  if (!conductor) return plot
  return {
    ...plot,
    placements: plot.placements.map((p) => {
      if (!p.faceConductor || p.id === conductor.id) return p
      return { ...p, rotation: facingRotation(p.x, p.y, conductor.x, conductor.y) }
    }),
  }
}

export function withStage(plot: Plot, stage: Stage): Plot {
  const prev = plot.stage
  let placements = plot.placements
  if (plot.conductorCentered && stage.width !== prev.width) {
    placements = placements.map((p) =>
      p.instrumentId === 'conductor-unit' ? { ...p, x: stage.width / 2 } : p,
    )
  }
  return applyFacing({ ...plot, stage, placements })
}

export function movePlacements(plot: Plot, ids: string[], dx: number, dy: number): Plot {
  const idset = new Set(ids)
  const standIds = new Set(
    plot.placements.filter((p) => idset.has(p.id) && p.standId).map((p) => p.standId),
  )
  let movedConductor = false
  const placements = plot.placements.map((p) => {
    const hit = idset.has(p.id) || (p.standId && standIds.has(p.standId))
    if (!hit) return p
    if (p.instrumentId === 'conductor-unit') movedConductor = true
    return { ...p, x: p.x + dx, y: p.y + dy }
  })
  return applyFacing({
    ...plot,
    placements,
    conductorCentered: movedConductor ? false : plot.conductorCentered,
  })
}

export function setRotation(plot: Plot, id: string, rotation: number, manual: boolean): Plot {
  const placements = plot.placements.map((p) => {
    if (p.id !== id) return p
    if (p.instrumentId === 'conductor-unit') return { ...p, rotation }
    return { ...p, rotation, faceConductor: manual ? false : p.faceConductor }
  })
  return { ...plot, placements }
}

/**
 * Put every player back on the default gaps, keeping section order and the arc around the conductor.
 * String rows leave 1 ft from the front chair back to the next stand. Undo restores the previous plot.
 */
export function restoreDefaultSpacing(plot: Plot): Plot {
  const conductor = conductorOf(plot.placements)
  if (!conductor) return plot
  const polar = plot.placements
    .filter((p) => p.instrumentId !== 'conductor-unit')
    .map((p) => ({
      p,
      r: Math.hypot(p.x - conductor.x, p.y - conductor.y),
      a: Math.atan2(p.x - conductor.x, p.y - conductor.y),
    }))
    .sort((a, b) => a.r - b.r || a.a - b.a)
  if (!polar.length) return plot
  const rows: (typeof polar)[] = []
  for (const item of polar) {
    const row = rows[rows.length - 1]
    const mean = row ? row.reduce((s, entry) => s + entry.r, 0) / row.length : 0
    if (!row || Math.abs(item.r - mean) > 3.5) rows.push([item])
    else row.push(item)
  }
  let radius = Math.max(12, rows[0].reduce((s, entry) => s + entry.r, 0) / rows[0].length)
  const placed: Placement[] = []
  let previous: string[] = []
  for (const row of rows) {
    row.sort((a, b) => a.a - b.a)
    const ids = row.map((entry) => entry.p.instrumentId)
    if (previous.length) radius += rowSeparation(previous, ids, plot.specs)
    const center = row.reduce((s, entry) => s + entry.a, 0) / row.length
    const gaps = row.slice(1).map((entry, index) => neighborGap(row[index].p.instrumentId, entry.p.instrumentId, plot.specs))
    const steps = gaps.map((gap) => 2 * Math.asin(Math.min(0.99, gap / (2 * Math.max(radius, 1)))))
    const total = steps.reduce((s, n) => s + n, 0)
    let cursor = center - total / 2
    row.forEach((entry, index) => {
      if (index > 0) cursor += steps[index - 1]
      placed.push({
        ...entry.p,
        x: conductor.x + Math.sin(cursor) * radius,
        y: conductor.y + Math.cos(cursor) * radius,
      })
    })
    previous = ids
  }
  const conductorPlacement = plot.placements.find((p) => p.instrumentId === 'conductor-unit')
  return applyFacing({
    ...plot,
    placements: conductorPlacement ? [conductorPlacement, ...placed] : placed,
  })
}

export function reaim(plot: Plot, ids: string[] | 'all'): Plot {
  const placements = plot.placements.map((p) => {
    if (p.instrumentId === 'conductor-unit') return p
    if (ids !== 'all' && !ids.includes(p.id)) return p
    return { ...p, faceConductor: true }
  })
  return applyFacing({ ...plot, placements })
}

export function addPlayer(
  plot: Plot,
  instrumentId: string,
  x: number,
  y: number,
  section?: string,
  figure?: 'female',
): Plot {
  const spec = specOf(plot.specs, instrumentId)
  const placement: Placement = {
    id: uid(),
    instrumentId,
    figure,
    x,
    y,
    rotation: instrumentId === 'conductor-unit' ? 180 : 0,
    faceConductor: instrumentId !== 'conductor-unit',
    section: section ?? defaultSection(spec),
    standId: null,
    w: instrumentId === 'percussion-area' ? spec.width.value : undefined,
    d: instrumentId === 'percussion-area' ? spec.depth.value : undefined,
  }
  return syncLabels(applyFacing({ ...plot, placements: [...plot.placements, placement] }))
}

export function defaultSection(spec: InstrumentSpec): string {
  if (spec.id === 'violin' || spec.id === 'violin-female') return '1st Violin'
  if (spec.id === 'string-bass') return 'Bass'
  if (spec.id === 'conductor-unit') return ''
  if (spec.id === 'violin-desk') return '1st Violin'
  if (spec.id === 'viola-desk') return 'Viola'
  if (spec.id === 'cello-desk') return 'Cello'
  if (spec.id === 'music-stand' || RETIRED_INSTRUMENTS.has(spec.id)) return ''
  return spec.name
}

export function deletePlacements(plot: Plot, ids: string[]): Plot {
  const idset = new Set(ids)
  const placements = plot.placements.filter((p) => !idset.has(p.id))
  return syncLabels({ ...plot, placements })
}

export function duplicatePlacements(plot: Plot, ids: string[]): { plot: Plot; ids: string[] } {
  const idset = new Set(ids)
  const chosen = plot.placements.filter((p) => idset.has(p.id) && p.instrumentId !== 'conductor-unit')
  const standMap = new Map<string, string>()
  const created: Placement[] = chosen.map((p) => {
    let standId = p.standId
    if (standId) {
      if (!standMap.has(standId)) standMap.set(standId, uid())
      standId = standMap.get(standId) ?? null
    }
    return { ...p, id: uid(), x: p.x + 2, y: p.y, standId }
  })
  const plotNext = syncLabels(
    applyFacing({ ...plot, placements: [...plot.placements, ...created] }),
  )
  return { plot: plotNext, ids: created.map((p) => p.id) }
}

export function patchPlacement(plot: Plot, id: string, patch: Partial<Placement>): Plot {
  const placements = plot.placements.map((p) => (p.id === id ? { ...p, ...patch, id: p.id } : p))
  return syncLabels(applyFacing({ ...plot, placements }))
}

export function patchMany(plot: Plot, ids: string[], patch: Partial<Placement>): Plot {
  const idset = new Set(ids)
  const placements = plot.placements.map((p) => (idset.has(p.id) ? { ...p, ...patch, id: p.id } : p))
  return syncLabels(applyFacing({ ...plot, placements }))
}

export function pairIntoStands(plot: Plot, ids: string[]): Plot {
  const idset = new Set(ids)
  const chosen = plot.placements.filter((p) => idset.has(p.id))
  if (chosen.length < 2) return plot
  const spec = specOf(plot.specs, chosen[0].instrumentId)
  const per = Math.max(1, spec.playersPerStand)
  const conductor = conductorOf(plot.placements)
  const sorted = [...chosen].sort((a, b) => {
    if (!conductor) return a.x - b.x || a.y - b.y
    const aa = Math.atan2(a.x - conductor.x, a.y - conductor.y)
    const bb = Math.atan2(b.x - conductor.x, b.y - conductor.y)
    const ra = Math.hypot(a.x - conductor.x, a.y - conductor.y)
    const rb = Math.hypot(b.x - conductor.x, b.y - conductor.y)
    const band = spec.depth.value || 4
    const ba = Math.round(ra / band)
    const bbnd = Math.round(rb / band)
    if (ba !== bbnd) return ba - bbnd
    return aa - bb
  })
  const standOf = new Map<string, string | null>()
  let i = 0
  while (i < sorted.length) {
    const group = sorted.slice(i, i + per)
    const standId = group.length >= 2 ? uid() : null
    for (const p of group) standOf.set(p.id, standId)
    i += per
  }
  const placements = plot.placements.map((p) =>
    standOf.has(p.id) ? { ...p, standId: standOf.get(p.id) ?? null } : p,
  )
  return syncLabels({ ...plot, placements })
}

/** Split a desk into two players. Each keeps the stand that is part of the player icon. */
export function ungroupDesk(plot: Plot, id: string): { plot: Plot; ids: string[] } {
  const desk = plot.placements.find((p) => p.id === id)
  const parts = desk ? deskParts(desk, plot.specs) : null
  const player = desk ? deskPlayer(desk.instrumentId) : undefined
  if (!desk || !parts || !player) return { plot, ids: [] }
  const leftId = uid()
  const rightId = uid()
  const shared = {
    rotation: desk.rotation,
    faceConductor: desk.faceConductor,
    section: desk.section,
    standId: null,
  }
  const made: Placement[] = [
    { id: leftId, instrumentId: player, x: parts.left.x, y: parts.left.y, ...shared },
    { id: rightId, instrumentId: player, x: parts.right.x, y: parts.right.y, ...shared },
  ]
  const placements = plot.placements.filter((p) => p.id !== desk.id).concat(made)
  return {
    plot: syncLabels(applyFacing({ ...plot, placements })),
    ids: [leftId, rightId],
  }
}

export function unpair(plot: Plot, ids: string[]): Plot {
  const idset = new Set(ids)
  const placements = plot.placements.map((p) => (idset.has(p.id) ? { ...p, standId: null } : p))
  return syncLabels({ ...plot, placements })
}

export interface SectionPlan {
  instrumentId: string
  section: string
  count: number
  layout: 'row' | 'arc'
  x: number
  y: number
  radius: number
  centerDeg: number
  gap: number
}

export function addSection(plot: Plot, plan: SectionPlan): Plot {
  const spec = specOf(plot.specs, plan.instrumentId)
  const per = Math.max(1, spec.playersPerStand)
  const gap = plan.gap > 0 ? plan.gap : spec.width.value + spec.extraRight
  const made = plan.layout === 'arc' ? arcPlayers(plan, per, gap) : rowPlayers(plan, per, gap, spec.depth.value)
  return syncLabels(applyFacing({ ...plot, placements: [...plot.placements, ...made] }))
}

function rowPlayers(plan: SectionPlan, per: number, gap: number, rowGap: number): Placement[] {
  const counts = splitRows(plan.count, per)
  const out: Placement[] = []
  counts.forEach((count, row) => {
    let standId: string | null = null
    let filled = 0
    for (let i = 0; i < count; i++) {
      if (per > 1 && filled === 0) standId = count - i >= 2 ? uid() : null
      out.push({
        id: uid(),
        instrumentId: plan.instrumentId,
        section: plan.section,
        x: plan.x + i * gap,
        y: plan.y + row * rowGap,
        rotation: 0,
        faceConductor: true,
        standId: per > 1 ? standId : null,
      })
      if (per > 1) {
        filled++
        if (filled >= per) {
          filled = 0
          standId = null
        }
      }
    }
  })
  return out
}

function arcPlayers(plan: SectionPlan, per: number, gap: number): Placement[] {
  const conductorX = plan.x
  const conductorY = plan.y
  const count = plan.count
  const radius = Math.max(4, plan.radius)
  const span = count <= 1 ? 0 : ((count - 1) * gap) / radius
  const center = (plan.centerDeg * Math.PI) / 180
  const start = center - span / 2
  const step = count <= 1 ? 0 : span / (count - 1)
  const out: Placement[] = []
  let standId: string | null = null
  let filled = 0
  for (let i = 0; i < count; i++) {
    if (per > 1 && filled === 0) standId = count - i >= 2 ? uid() : null
    const t = start + step * i
    out.push({
      id: uid(),
      instrumentId: plan.instrumentId,
      section: plan.section,
      x: conductorX + Math.sin(t) * radius,
      y: conductorY + Math.cos(t) * radius,
      rotation: 0,
      faceConductor: true,
      standId: per > 1 ? standId : null,
    })
    if (per > 1) {
      filled++
      if (filled >= per) {
        filled = 0
        standId = null
      }
    }
  }
  return out
}

function splitRows(count: number, per: number): number[] {
  if (count <= 6) return [count]
  const half = Math.ceil(count / 2)
  if (per <= 1) return [half, count - half]
  const a = Math.max(per, Math.round(half / per) * per)
  const b = count - a
  if (a > 0 && b > 0) return [a, b]
  return [count]
}

export function arrangeArc(
  plot: Plot,
  ids: string[],
  radius: number,
  startDeg: number,
  endDeg: number,
): Plot {
  const conductor = conductorOf(plot.placements)
  if (!conductor) return plot
  const idset = new Set(ids.filter((id) => plot.placements.find((p) => p.id === id && p.instrumentId !== 'conductor-unit')))
  const chosen = plot.placements.filter((p) => idset.has(p.id))
  if (chosen.length === 0) return plot
  const ordered = [...chosen].sort((a, b) => a.x - b.x)
  const n = ordered.length
  const positions = new Map<string, { x: number; y: number }>()
  ordered.forEach((p, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1)
    const deg = startDeg + (endDeg - startDeg) * t
    const rad = (deg * Math.PI) / 180
    positions.set(p.id, {
      x: conductor.x + Math.sin(rad) * radius,
      y: conductor.y + Math.cos(rad) * radius,
    })
  })
  const placements = plot.placements.map((p) => {
    const pos = positions.get(p.id)
    return pos ? { ...p, ...pos, faceConductor: true } : p
  })
  return applyFacing({ ...plot, placements })
}

export function finishGesture(
  plot: Plot,
  movedIds: string[],
  step: number,
  respect: boolean,
): Plot {
  let placements = plot.placements
  if (step > 0 && movedIds.length) {
    const primary = placements.find((p) => p.id === movedIds[0])
    if (primary) {
      const sx = snap(primary.x, step) - primary.x
      const sy = snap(primary.y, step) - primary.y
      const ids = new Set(partnerIds(placements, movedIds))
      placements = placements.map((p) => (ids.has(p.id) ? { ...p, x: p.x + sx, y: p.y + sy } : p))
    }
  }
  if (respect) placements = resolveSpacing(placements, plot.specs, partnerIds(placements, movedIds))
  return syncLabels(applyFacing({ ...plot, placements }))
}

export function partnerIds(placements: Placement[], ids: string[]): string[] {
  const idset = new Set(ids)
  const stands = new Set(placements.filter((p) => idset.has(p.id) && p.standId).map((p) => p.standId))
  return placements.filter((p) => idset.has(p.id) || (p.standId && stands.has(p.standId))).map((p) => p.id)
}

export function standGroups(placements: Placement[]): Map<string, Placement[]> {
  const map = new Map<string, Placement[]>()
  for (const p of placements) {
    if (!p.standId) continue
    const list = map.get(p.standId) ?? []
    list.push(p)
    map.set(p.standId, list)
  }
  return map
}

export function sharedStandPose(players: Placement[], distance: number): { x: number; y: number; rotation: number } {
  const mx = players.reduce((s, p) => s + p.x, 0) / players.length
  const my = players.reduce((s, p) => s + p.y, 0) / players.length
  const rotation = meanAngle(players.map((p) => p.rotation))
  const { front } = axes(rotation)
  return { x: mx + front.x * distance, y: my + front.y * distance, rotation }
}

export function sectionStats(plot: Plot): { section: string; count: number; stands: number; showStands: boolean }[] {
  const groups = new Map<string, Placement[]>()
  for (const p of plot.placements) {
    if (!p.section) continue
    const list = groups.get(p.section) ?? []
    list.push(p)
    groups.set(p.section, list)
  }
  return [...groups.entries()]
    .map(([section, players]) => {
      const showStands =
        players.some((p) => isDesk(p.instrumentId)) ||
        players.some((p) => specOf(plot.specs, p.instrumentId).playersPerStand > 1)
      const standIds = new Set<string>()
      let solos = 0
      let count = 0
      for (const p of players) {
        if (isDesk(p.instrumentId)) {
          count += 2
          solos += 1
          continue
        }
        count += 1
        const spec = specOf(plot.specs, p.instrumentId)
        if (p.noStand || (!spec.usesStand && spec.playersPerStand <= 1)) continue
        if (p.standId) standIds.add(p.standId)
        else solos += 1
      }
      return { section, count, stands: standIds.size + solos, showStands }
    })
    .sort((a, b) => a.section.localeCompare(b.section))
}

export function sectionLabelText(stat: { section: string; count: number; stands: number; showStands: boolean }): string {
  const base = `${stat.section.toUpperCase()} × ${stat.count}`
  if (!stat.showStands) return base
  const word = stat.stands === 1 ? 'stand' : 'stands'
  return `${base} (${stat.stands} ${word})`
}

/** Georgia caps at the stage label size, in feet. */
const LABEL_CHAR_FT = 0.64

interface Box {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

export function labelFootprint(text: string, x: number, y: number, align: 'start' | 'middle' | 'end' = 'middle'): Box {
  const w = Math.max(3.6, text.length * LABEL_CHAR_FT)
  const minX = align === 'start' ? x : align === 'end' ? x - w : x - w / 2
  const maxX = align === 'start' ? x + w : align === 'end' ? x : x + w / 2
  return { minX, maxX, minY: y - 0.35, maxY: y + 1.15 }
}

function cornersBox(corners: { x: number; y: number }[]): Box {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const c of corners) {
    minX = Math.min(minX, c.x)
    maxX = Math.max(maxX, c.x)
    minY = Math.min(minY, c.y)
    maxY = Math.max(maxY, c.y)
  }
  return { minX, maxX, minY, maxY }
}

function boxesOverlap(a: Box, b: Box, pad: number): boolean {
  return a.minX < b.maxX + pad && a.maxX > b.minX - pad && a.minY < b.maxY + pad && a.maxY > b.minY - pad
}

function labelCoversIcon(
  text: string,
  x: number,
  y: number,
  placements: Placement[],
  align: 'start' | 'middle' | 'end' = 'middle',
  specs?: InstrumentSpec[],
): boolean {
  const box = labelFootprint(text, x, y, align)
  for (const p of placements) {
    if (!p.section && p.instrumentId !== 'conductor-unit') continue
    if (boxesOverlap(box, cornersBox(iconCorners(p, specs)), 0.3)) return true
  }
  return false
}

function nearestPlayer(
  x: number,
  y: number,
  placements: Placement[],
): { section: string; distance: number } | null {
  let best: { section: string; distance: number } | null = null
  for (const p of placements) {
    if (!p.section) continue
    const distance = Math.hypot(p.x - x, p.y - y)
    if (!best || distance < best.distance) best = { section: p.section, distance }
  }
  return best
}

/** A label belongs beside its section when the closest player is one of its own, and not a stage away. */
export function labelMismatches(plot: Plot): { section: string; nearest: string; distance: number }[] {
  const out: { section: string; nearest: string; distance: number }[] = []
  for (const label of plot.labels) {
    if (label.kind !== 'section' || !label.section) continue
    const nearest = nearestPlayer(label.x, label.y, plot.placements)
    if (!nearest || nearest.section !== label.section || nearest.distance > 8) {
      out.push({
        section: label.section,
        nearest: nearest?.section ?? '',
        distance: nearest?.distance ?? Infinity,
      })
    }
  }
  const sections = plot.labels.filter((l) => l.kind === 'section' && l.section)
  for (let i = 0; i < sections.length; i++) {
    for (let j = i + 1; j < sections.length; j++) {
      const a = sections[i]
      const b = sections[j]
      const fa = labelFootprint(a.text, a.x, a.y, a.align)
      const fb = labelFootprint(b.text, b.x, b.y, b.align)
      const hit = fa.minX < fb.maxX && fa.maxX > fb.minX && fa.minY < fb.maxY && fa.maxY > fb.minY
      if (hit) {
        out.push({ section: a.section ?? '', nearest: b.section ?? '', distance: 0 })
      }
    }
  }
  return out
}

function proposeSectionLabel(
  players: Placement[],
  conductor: Placement | undefined,
  text: string,
  placements: Placement[],
  specs?: InstrumentSpec[],
): {
  x: number
  y: number
  align: 'start' | 'middle' | 'end'
  options: { x: number; y: number; align: 'start' | 'middle' | 'end' }[]
} {
  const boxes = players.map((p) => cornersBox(iconCorners(p, specs)))
  const minX = Math.min(...boxes.map((b) => b.minX))
  const maxX = Math.max(...boxes.map((b) => b.maxX))
  const minY = Math.min(...boxes.map((b) => b.minY))
  const maxY = Math.max(...boxes.map((b) => b.maxY))
  const section = players[0].section
  if (!conductor) return { x: (minX + maxX) / 2, y: maxY + 1.5, align: 'middle', options: [] }
  const cx = conductor.x
  const cy = conductor.y
  const sx = players.reduce((s, p) => s + p.x, 0) / players.length
  const sy = players.reduce((s, p) => s + p.y, 0) / players.length
  const dx = sx - cx
  const dy = sy - cy
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const angle = Math.atan2(dx, dy)
  const outerR = Math.max(...players.map((p) => Math.hypot(p.x - cx, p.y - cy)))
  // Only the open side of this wedge, plus just upstage or downstage of the arc.
  // Text on the left grows left; text on the right grows right, so it cannot cross the next section.
  const candidates: { x: number; y: number; align: 'start' | 'middle' | 'end' }[] = []
  for (const gap of [1.15, 2.1, 3.1]) {
    if (angle < -0.1) candidates.push({ x: minX - gap, y: sy, align: 'end' })
    if (angle > 0.1) candidates.push({ x: maxX + gap, y: sy, align: 'start' })
    candidates.push({ x: sx, y: maxY + gap, align: 'middle' })
    candidates.push({ x: sx, y: minY - gap - 0.3, align: 'middle' })
    candidates.push({
      x: cx + ux * (outerR + gap + 1),
      y: cy + uy * (outerR + gap + 1),
      align: 'middle',
    })
  }
  for (const p of players) {
    const px = p.x - cx
    const py = p.y - cy
    const pr = Math.hypot(px, py) || 1
    const pux = px / pr
    const puy = py / pr
    const pa = Math.atan2(px, py)
    const tx = pa < 0 ? -puy : puy
    const ty = pa < 0 ? pux : -pux
    const align = pa < 0 ? 'end' : 'start'
    for (const gap of [2.1, 3.2]) {
      candidates.push({ x: p.x + pux * gap, y: p.y + puy * gap, align: 'middle' })
      candidates.push({ x: p.x + tx * gap, y: p.y + ty * gap, align })
    }
  }
  const ranked: { x: number; y: number; align: 'start' | 'middle' | 'end'; distance: number; cover: boolean; overhang: number }[] = []
  for (const at of candidates) {
    const near = nearestPlayer(at.x, at.y, placements)
    if (!near || near.section !== section || near.distance > 7) continue
    if (Math.hypot(at.x - cx, at.y - cy) < 7.5) continue
    const foot = labelFootprint(text, at.x, at.y, at.align)
    const overhang =
      Math.max(0, minX - foot.minX) + Math.max(0, foot.maxX - maxX) + Math.max(0, foot.maxY - (maxY + 6))
    ranked.push({
      ...at,
      distance: near.distance,
      cover: labelCoversIcon(text, at.x, at.y, placements, at.align, specs),
      overhang,
    })
  }
  ranked.sort((a, b) => Number(a.cover) - Number(b.cover) || a.overhang - b.overhang || a.distance - b.distance)
  const options: { x: number; y: number; align: 'start' | 'middle' | 'end' }[] = ranked
    .filter((at) => !at.cover)
    .slice(0, 8)
  if (!options.length) {
    const extra: { x: number; y: number; align: 'start' | 'middle' | 'end' }[] = []
    for (let gap = 1.2; gap <= 6; gap += 0.45) {
      extra.push({ x: sx, y: minY - gap, align: 'middle' })
      extra.push({ x: sx, y: maxY + gap, align: 'middle' })
      if (angle < 0) extra.push({ x: minX - gap, y: sy, align: 'end' })
      else extra.push({ x: maxX + gap, y: sy, align: 'start' })
    }
    for (const at of extra) {
      const near = nearestPlayer(at.x, at.y, placements)
      if (!near || near.section !== section || near.distance > 8) continue
      if (Math.hypot(at.x - cx, at.y - cy) < 7.5) continue
      if (labelCoversIcon(text, at.x, at.y, placements, at.align, specs)) continue
      options.push(at)
      if (options.length >= 6) break
    }
  }
  if (options.length) return { ...options[0], options }
  return { x: sx, y: minY - 1.8, align: 'middle', options: [] }
}

function repairLabels(
  draft: { text: string; x: number; y: number; section: string; align: 'start' | 'middle' | 'end' }[],
  placements: Placement[],
  specs?: InstrumentSpec[],
): void {
  const bad = (item: (typeof draft)[number], x = item.x, y = item.y, align = item.align) => {
    const near = nearestPlayer(x, y, placements)
    if (!near || near.section !== item.section || near.distance > 8) return true
    const conductor = placements.find((p) => p.instrumentId === 'conductor-unit')
    if (conductor && Math.hypot(x - conductor.x, y - conductor.y) < 7.5) return true
    const own = placements.filter((p) => p.section === item.section)
    if (labelCoversIcon(item.text, x, y, own, align, specs)) return true
    const box = labelFootprint(item.text, x, y, align)
    return draft.some((peer) => {
      if (peer === item) return false
      const other = labelFootprint(peer.text, peer.x, peer.y, peer.align)
      return box.minX < other.maxX && box.maxX > other.minX && box.minY < other.maxY && box.maxY > other.minY
    })
  }
  for (let pass = 0; pass < 4; pass++) for (const item of draft) {
    if (!bad(item)) continue
    const players = placements.filter((p) => p.section === item.section)
    const sx = players.reduce((s, p) => s + p.x, 0) / players.length
    const sy = players.reduce((s, p) => s + p.y, 0) / players.length
    let fixed = false
    for (let dist = 1.4; dist <= 7 && !fixed; dist += 0.45) {
      for (let step = 0; step < 16 && !fixed; step++) {
        const t = (step / 16) * Math.PI * 2
        const align = Math.cos(t) < -0.3 ? 'end' : Math.cos(t) > 0.3 ? 'start' : 'middle'
        const x = sx + Math.cos(t) * dist
        const y = sy + Math.sin(t) * dist
        if (!bad(item, x, y, align)) {
          item.x = x
          item.y = y
          item.align = align
          fixed = true
        }
      }
    }
  }
}

export function syncLabels(plot: Plot): Plot {
  const stats = sectionStats(plot)
  const labels: LabelItem[] = plot.labels.filter((l) => l.kind === 'text')
  const conductor = conductorOf(plot.placements)
  const fresh: {
    text: string
    x: number
    y: number
    section: string
    align: 'start' | 'middle' | 'end'
    options: { x: number; y: number; align: 'start' | 'middle' | 'end' }[]
    radius: number
  }[] = []
  for (const stat of stats) {
    if (plot.hiddenSections.includes(stat.section)) continue
    const existing = plot.labels.find((l) => l.kind === 'section' && l.section === stat.section)
    const text = sectionLabelText(stat)
    if (existing) {
      labels.push({ ...existing, text })
      continue
    }
    const players = plot.placements.filter((p) => p.section === stat.section)
    if (!players.length) continue
    const at = proposeSectionLabel(players, conductor, text, plot.placements, plot.specs)
    const radius = conductor
      ? players.reduce((s, p) => s + Math.hypot(p.x - conductor.x, p.y - conductor.y), 0) / players.length
      : 0
    fresh.push({
      text,
      x: at.x,
      y: at.y,
      section: stat.section,
      align: at.align,
      options: at.options?.length ? at.options : [{ x: at.x, y: at.y, align: at.align }],
      radius,
    })
  }
  if (fresh.length) {
    repairLabels(fresh, plot.placements, plot.specs)
    for (const item of fresh) {
      labels.push({
        id: uid(),
        kind: 'section',
        section: item.section,
        text: item.text,
        align: item.align,
        x: round3(item.x),
        y: round3(item.y),
      })
    }
  }
  return { ...plot, labels: labels.slice(0, 0) }
}

export function resetSpecsToFactory(specs: InstrumentSpec[], id?: string): InstrumentSpec[] {
  if (!id) return cloneSpecs(FACTORY_SPECS)
  return specs.map((s) => {
    if (s.id !== id) return s
    const factory = FACTORY_SPECS.find((f) => f.id === id)
    return factory ? cloneSpecs([factory])[0] : s
  })
}

export function normalizeSpec(spec: InstrumentSpec): InstrumentSpec {
  const width = clampRange(spec.width)
  const depth = clampRange(spec.depth)
  const area = clampRange(spec.area)
  return {
    ...spec,
    width,
    depth,
    area,
    playersPerStand: Math.max(1, Math.round(spec.playersPerStand || 1)),
    standDistance: Math.max(0, spec.standDistance || 0),
    extraRight: Math.max(0, spec.extraRight || 0),
    bellBack: Math.max(0, spec.bellBack || 0),
    bellRight: Math.max(0, spec.bellRight || 0),
    slideFront: Math.max(0, spec.slideFront || 0),
  }
}

function clampRange(range: { min: number; max: number; value: number }) {
  let { min, max, value } = range
  if (!Number.isFinite(min)) min = 0
  if (!Number.isFinite(max)) max = min
  if (!Number.isFinite(value)) value = min
  if (max < min) max = min
  if (value < min) value = min
  if (value > max) value = max
  return { min, max, value: round3(value) }
}

export function addRiser(plot: Plot): Plot {
  const riser: Riser = {
    id: uid(),
    name: 'Riser',
    x: 2,
    y: plot.stage.depth * 0.45,
    w: Math.max(8, plot.stage.width - 4),
    d: plot.stage.depth * 0.4,
    heightIn: 8,
  }
  return { ...plot, stage: { ...plot.stage, risers: [...plot.stage.risers, riser] } }
}

export { FACTORY_SPECS }
