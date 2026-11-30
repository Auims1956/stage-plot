import { RETIRED_INSTRUMENTS } from './desks'
import { familyOf } from './spacingRules'
import { cloneSpecs, FACTORY_SPECS } from './factory'
import { createPlot, normalizeSpec, syncLabels } from './model'
import type { InstrumentSpec, Plot, UserTemplate } from './types'

const STORAGE_KEY = 'nms-stage-plots-v1'

/**
 * Persistence boundary. The editor talks only to this interface.
 * Local storage is the offline copy. CloudStagePlotRepository adds the signed-in account.
 */
export interface StagePlotRepository {
  load(): Promise<Persisted>
  save(data: Persisted): Promise<void>
}

export interface Persisted {
  defaults: InstrumentSpec[]
  plots: Plot[]
  templates: UserTemplate[]
  activePlotId: string
}

export class LocalStorageStagePlotRepository implements StagePlotRepository {
  private readonly key: string

  constructor(key = STORAGE_KEY) {
    this.key = key
  }

  async load(): Promise<Persisted> {
    return readLocal(this.key)
  }

  async save(data: Persisted): Promise<void> {
    writeLocal(data, this.key)
  }
}

/** Signed-in library. Local storage stays the offline copy and the file:// fallback. */
export class CloudStagePlotRepository implements StagePlotRepository {
  private readonly local: LocalStorageStagePlotRepository

  constructor(local = new LocalStorageStagePlotRepository()) {
    this.local = local
  }

  async load(): Promise<Persisted> {
    const local = await this.local.load()
    try {
      const { authMe, getLibrary, setCloudSync } = await import('./api')
      const me = await authMe()
      if (!me) {
        setCloudSync(false)
        return local
      }
      const remote = await getLibrary()
      if (remote.empty || !remote.data) {
        setCloudSync(false)
        return local
      }
      setCloudSync(true)
      return normalizePersisted(remote.data)
    } catch {
      return local
    }
  }

  async save(data: Persisted): Promise<void> {
    await this.local.save(data)
    const { cloudSyncEnabled, putLibrary } = await import('./api')
    if (!cloudSyncEnabled()) return
    await putLibrary(data)
  }
}

export const stagePlotRepository: StagePlotRepository = new CloudStagePlotRepository()

export function readLocal(key = STORAGE_KEY): Persisted {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fresh()
    return normalizePersisted(JSON.parse(raw) as Partial<Persisted>)
  } catch {
    return fresh()
  }
}

export function writeLocal(data: Persisted, key = STORAGE_KEY) {
  localStorage.setItem(key, JSON.stringify(data))
}

export function normalizePersisted(data: Partial<Persisted>): Persisted {
  const defaults = mergeSpecs(data.defaults)
  const plots = (data.plots ?? []).map(preparePlot).filter((p) => p.placements.length > 0)
  if (!plots.length) return fresh()
  const active = plots.some((p) => p.id === data.activePlotId) ? data.activePlotId! : plots[0].id
  const templates = (data.templates ?? []).map((template) => ({
    ...template,
    plot: preparePlot(template.plot),
  }))
  return { defaults, plots, templates, activePlotId: active }
}

export function localHasWork(data: Persisted): boolean {
  if (data.templates.length > 0 || data.plots.length > 1) return true
  const plot = data.plots[0]
  return !!plot && (plot.placements.length > 1 || plot.name !== 'Untitled session')
}

export function mergeLibraries(cloud: Persisted, local: Persisted): Persisted {
  const plots = [...cloud.plots]
  for (const plot of local.plots) {
    if (!plots.some((item) => item.id === plot.id)) plots.push(plot)
  }
  const templates = [...cloud.templates]
  for (const template of local.templates) {
    if (!templates.some((item) => item.id === template.id)) templates.push(template)
  }
  const active = plots.some((plot) => plot.id === cloud.activePlotId) ? cloud.activePlotId : plots[0].id
  return { defaults: cloud.defaults.length ? cloud.defaults : local.defaults, plots, templates, activePlotId: active }
}

export function loadPersisted(): Promise<Persisted> {
  return stagePlotRepository.load()
}

let cloudTimer: ReturnType<typeof setTimeout> | null = null

export function savePersisted(data: Persisted): void {
  writeLocal(data)
  if (cloudTimer) clearTimeout(cloudTimer)
  cloudTimer = setTimeout(() => {
    cloudTimer = null
    void stagePlotRepository.save(data).catch(() => undefined)
  }, 700)
}

function fresh(): Persisted {
  const defaults = cloneSpecs(FACTORY_SPECS)
  const plot = createPlot('Untitled session', defaults)
  return { defaults, plots: [plot], templates: [], activePlotId: plot.id }
}

function mergeSpecs(incoming: InstrumentSpec[] | undefined): InstrumentSpec[] {
  const byId = new Map((incoming ?? []).map((s) => [s.id, s]))
  return FACTORY_SPECS.map((factory) => {
    const found = byId.get(factory.id)
    if (!found) return cloneSpecs([factory])[0]
    const merged = normalizeSpec({ ...factory, ...found, id: factory.id, name: found.name || factory.name })
    if (familyOf(factory.id)) {
      const oldTable =
        Math.abs((found.width?.max ?? 0) - (found.width?.min ?? 0)) > 0.05 ||
        Math.abs((found.depth?.max ?? 0) - (found.depth?.min ?? 0)) > 0.05 ||
        legacySpacing(found)
      if (oldTable || found.extraRight || found.bellBack || found.bellRight || found.slideFront) {
        return {
          ...merged,
          width: { ...factory.width },
          depth: { ...factory.depth },
          standDistance: factory.standDistance,
          spaceMode: 'row',
          extraRight: 0,
          bellBack: 0,
          bellRight: 0,
          slideFront: 0,
        }
      }
      // A saved spaceMode of "none" used to take desks out of Fix spacing.
      return { ...merged, spaceMode: 'row' }
    }
    return merged
  })
}

/** Earlier universal tables, before the near-edge measurement. */
function legacySpacing(found: InstrumentSpec): boolean {
  const triples = [
    { w: 4, d: 4.5, s: 2 },
    { w: 4, d: 4, s: 1.5 },
    { w: 3.5, d: 4, s: 1.5 },
    { w: 3.5, d: 4.5, s: 2 },
  ]
  const near = (a: number, b: number) => Math.abs(a - b) < 0.05
  return triples.some(
    (t) => near(found.width?.value ?? 0, t.w) && near(found.depth?.value ?? 0, t.d) && near(found.standDistance ?? 0, t.s),
  )
}

/** The old default was 2 ft. Anything still stored as 2 is that default, and becomes 1 ft. */
function migrateGrid(grid: number | undefined): number {
  if (!(grid && grid > 0)) return 1
  if (Math.abs(grid - 2) < 1e-6) return 1
  return grid
}

function normalizePlot(plot: Plot): Plot {
  const specs = mergeSpecs(plot.specs)
  const placements = (plot.placements ?? [])
    .filter((p) => !RETIRED_INSTRUMENTS.has(p.instrumentId))
    .map((p) => (p.instrumentId === 'conductor-unit' ? uprightConductor(p) : p))
  return {
    ...plot,
    specs,
    placements,
    labels: (plot.labels ?? []).filter((label) => label.section !== 'Celeste'),
    hiddenSections: plot.hiddenSections ?? [],
    stage: {
      ...plot.stage,
      grid: migrateGrid(plot.stage.grid),
      risers: plot.stage.risers ?? [],
      frontWidth: plot.stage.frontWidth || plot.stage.width,
      curve: plot.stage.curve || 0,
    },
  }
}

/** A palette drop used to store rotation 0, which drew him head-down. 180 faces the players. */
function uprightConductor<T extends { rotation: number }>(placement: T): T {
  const rotation = ((placement.rotation % 360) + 360) % 360
  if (rotation < 0.5 || rotation > 359.5) return { ...placement, rotation: 180 }
  return placement
}

/** Drop retired instruments and refresh section labels. Safe for old saves and imports. */
export function preparePlot(plot: Plot): Plot {
  return syncLabels(normalizePlot(plot))
}

export function prepareSpecs(incoming: InstrumentSpec[] | undefined): InstrumentSpec[] {
  return mergeSpecs(incoming)
}

export interface Bundle {
  format: 'nashville-music-scoring-stage-plot'
  version: 1
  defaults?: InstrumentSpec[]
  plots?: Plot[]
  templates?: UserTemplate[]
}

export function bundleOf(data: Persisted, plot?: Plot): Bundle {
  return {
    format: 'nashville-music-scoring-stage-plot',
    version: 1,
    defaults: data.defaults,
    plots: plot ? [plot] : data.plots,
    templates: data.templates,
  }
}

export function parseBundle(text: string): Bundle {
  const data = JSON.parse(text) as Bundle
  if (!data || data.format !== 'nashville-music-scoring-stage-plot') {
    throw new Error('This file is not a Nashville Music Scoring stage plot.')
  }
  return data
}
