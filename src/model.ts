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
    grid: 2,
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

export function ensureConductor(plot: Plot): Plot {
  if (conductorOf(plot.placements)) return plot
  return {
    ...plot,
    placements: [conductorPlacement(plot.stage), ...plot.placements],
    conductorCentered: true,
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
    rotation: 0,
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
  if (spec.id === 'music-stand' || spec.id === 'podium' || spec.id === 'conductor-stand') return ''
  return spec.name
}

export function deletePlacements(plot: Plot, ids: string[]): Plot {
  const idset = new Set(ids)
  const placements = plot.placements.filter(
    (p) => p.instrumentId === 'conductor-unit' || !idset.has(p.id),
  )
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
      const showStands = players.some((p) => specOf(plot.specs, p.instrumentId).playersPerStand > 1)
      const standIds = new Set<string>()
      let solos = 0
      for (const p of players) {
        const spec = specOf(plot.specs, p.instrumentId)
        if (!spec.usesStand && spec.playersPerStand <= 1) continue
        if (p.standId) standIds.add(p.standId)
        else solos += 1
      }
      return { section, count: players.length, stands: standIds.size + solos, showStands }
    })
    .sort((a, b) => a.section.localeCompare(b.section))
}

export function sectionLabelText(stat: { section: string; count: number; stands: number; showStands: boolean }): string {
  const base = `${stat.section.toUpperCase()} × ${stat.count}`
  if (!stat.showStands) return base
  const word = stat.stands === 1 ? 'stand' : 'stands'
  return `${base} (${stat.stands} ${word})`
}

/** Georgia caps at the stage label size, in feet. Wide enough that the box covers the ink. */
const LABEL_CHAR_FT = 0.7

interface Box {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

export function labelFootprint(text: string, x: number, y: number): Box {
  const w = Math.max(4.4, text.length * LABEL_CHAR_FT)
  return { minX: x - w / 2, maxX: x + w / 2, minY: y - 0.4, maxY: y + 1.2 }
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

function proposeSectionLabel(
  players: Placement[],
  conductor: Placement | undefined,
  text: string,
): { x: number; y: number } {
  const boxes = players.map((p) => cornersBox(iconCorners(p)))
  const minX = Math.min(...boxes.map((b) => b.minX))
  const maxX = Math.max(...boxes.map((b) => b.maxX))
  const maxY = Math.max(...boxes.map((b) => b.maxY))
  const cx = players.reduce((s, p) => s + p.x, 0) / players.length
  const cy = players.reduce((s, p) => s + p.y, 0) / players.length
  const w = Math.max(4.4, text.length * LABEL_CHAR_FT)
  if (!conductor) return { x: cx, y: maxY + 2.4 }
  const dx = cx - conductor.x
  const dy = cy - conductor.y
  const angle = Math.atan2(dx, dy)
  // Back-center sections (percussion, violas) get the label upstage of the arc.
  if (Math.abs(angle) < 0.55 && dy > 16) return { x: cx, y: maxY + 2.4 }
  if (dx <= 0) return { x: minX - 1.8 - w / 2, y: cy }
  return { x: maxX + 1.8 + w / 2, y: cy }
}

function relaxLabels(
  draft: { text: string; x: number; y: number }[],
  obstacles: Box[],
  conductorX: number,
): void {
  const home = draft.map((item) => (item.x < conductorX ? 'left' : 'right'))
  for (let pass = 0; pass < 60; pass++) {
    let moved = false
    for (let i = 0; i < draft.length; i++) {
      const item = draft[i]
      const box = labelFootprint(item.text, item.x, item.y)
      for (const ob of obstacles) {
        if (!boxesOverlap(box, ob, 0.9)) continue
        // Stay in the margin beside the section. Never walk a label back across the players.
        if (home[i] === 'left') item.x -= 0.9
        else item.x += 0.9
        moved = true
        break
      }
    }
    for (let i = 0; i < draft.length; i++) {
      for (let j = i + 1; j < draft.length; j++) {
        const a = labelFootprint(draft[i].text, draft[i].x, draft[i].y)
        const b = labelFootprint(draft[j].text, draft[j].x, draft[j].y)
        if (!boxesOverlap(a, b, 0.7)) continue
        if (draft[i].y >= draft[j].y) draft[i].y += 0.85
        else draft[j].y += 0.85
        moved = true
      }
    }
    if (!moved) break
  }
}

export function syncLabels(plot: Plot): Plot {
  const stats = sectionStats(plot)
  const labels: LabelItem[] = plot.labels.filter((l) => l.kind === 'text')
  const conductor = conductorOf(plot.placements)
  const fresh: { text: string; x: number; y: number; section: string }[] = []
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
    const at = proposeSectionLabel(players, conductor, text)
    fresh.push({ text, x: at.x, y: at.y, section: stat.section })
  }
  if (fresh.length) {
    const obstacles = plot.placements.map((p) => cornersBox(iconCorners(p)))
    relaxLabels(fresh, obstacles, conductor?.x ?? 0)
    for (const item of fresh) {
      labels.push({
        id: uid(),
        kind: 'section',
        section: item.section,
        text: item.text,
        x: round3(item.x),
        y: round3(item.y),
      })
    }
  }
  return { ...plot, labels }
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
