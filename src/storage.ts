import { cloneSpecs, FACTORY_SPECS } from './factory'
import { createPlot, ensureConductor, normalizeSpec } from './model'
import type { InstrumentSpec, Plot, UserTemplate } from './types'

const KEY = 'nms-stage-plots-v1'

export interface Persisted {
  defaults: InstrumentSpec[]
  plots: Plot[]
  templates: UserTemplate[]
  activePlotId: string
}

export function loadPersisted(): Persisted {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return fresh()
    const data = JSON.parse(raw) as Partial<Persisted>
    const defaults = mergeSpecs(data.defaults)
    const plots = (data.plots ?? []).map(normalizePlot).filter((p) => p.placements.length > 0)
    if (!plots.length) return fresh()
    const active = plots.some((p) => p.id === data.activePlotId) ? data.activePlotId! : plots[0].id
    return { defaults, plots, templates: data.templates ?? [], activePlotId: active }
  } catch {
    return fresh()
  }
}

export function savePersisted(data: Persisted) {
  localStorage.setItem(KEY, JSON.stringify(data))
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
    return normalizeSpec({ ...factory, ...found, id: factory.id, name: found.name || factory.name })
  })
}

function normalizePlot(plot: Plot): Plot {
  const specs = mergeSpecs(plot.specs)
  return ensureConductor({
    ...plot,
    specs,
    labels: plot.labels ?? [],
    hiddenSections: plot.hiddenSections ?? [],
    stage: {
      ...plot.stage,
      grid: plot.stage.grid || 2,
      risers: plot.stage.risers ?? [],
      frontWidth: plot.stage.frontWidth || plot.stage.width,
      curve: plot.stage.curve || 0,
    },
  })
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
