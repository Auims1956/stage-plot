import { RETIRED_INSTRUMENTS } from './desks'
import { cloneSpecs, FACTORY_SPECS } from './factory'
import { createPlot, normalizeSpec, syncLabels } from './model'
import type { InstrumentSpec, Plot, UserTemplate } from './types'

const STORAGE_KEY = 'nms-stage-plots-v1'

/**
 * Persistence boundary. The app talks only to this interface.
 * LocalStorageStagePlotRepository is the current implementation.
 * A paid host would add an API repository with the same load/save shape,
 * after these methods are allowed to return Promises. usePlot is the only caller.
 */
export interface StagePlotRepository {
  load(): Persisted
  save(data: Persisted): void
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

  load(): Persisted {
    try {
      const raw = localStorage.getItem(this.key)
      if (!raw) return fresh()
      const data = JSON.parse(raw) as Partial<Persisted>
      const defaults = mergeSpecs(data.defaults)
      const plots = (data.plots ?? []).map(preparePlot).filter((p) => p.placements.length > 0)
      if (!plots.length) return fresh()
      const active = plots.some((p) => p.id === data.activePlotId) ? data.activePlotId! : plots[0].id
      const templates = (data.templates ?? []).map((template) => ({
        ...template,
        plot: preparePlot(template.plot),
      }))
      return { defaults, plots, templates, activePlotId: active }
    } catch {
      return fresh()
    }
  }

  save(data: Persisted): void {
    localStorage.setItem(this.key, JSON.stringify(data))
  }
}

export const stagePlotRepository: StagePlotRepository = new LocalStorageStagePlotRepository()

export function loadPersisted(): Persisted {
  return stagePlotRepository.load()
}

export function savePersisted(data: Persisted): void {
  stagePlotRepository.save(data)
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
    if ((merged.category === 'woodwinds' || merged.category === 'brass') && merged.standDistance === 2) {
      return { ...merged, standDistance: 1.5 }
    }
    return merged
  })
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
