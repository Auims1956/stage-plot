import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { cloneSpecs } from './factory'
import { warningsFor } from './geometry'
import {
  createPlot,
  normalizeSpec,
  syncLabels,
} from './model'
import { loadPersisted, preparePlot, prepareSpecs, readLocal, savePersisted, type Persisted } from './storage'
import { BUILTIN_TEMPLATES } from './templates'
import type { InstrumentSpec, Plot, UserTemplate } from './types'
import { uid } from './types'

interface Hist {
  past: Plot[]
  present: Plot
  future: Plot[]
}

export function usePlotStore() {
  const initial = useRef<Persisted | null>(null)
  if (!initial.current) initial.current = readLocal()
  const boot = initial.current
  const [ready, setReady] = useState(false)
  const [defaults, setDefaults] = useState<InstrumentSpec[]>(boot.defaults)
  const [plots, setPlots] = useState<Plot[]>(boot.plots)
  const [templates, setTemplates] = useState<UserTemplate[]>(boot.templates)
  const [activeId, setActiveId] = useState(boot.activePlotId)
  const [hist, setHist] = useState<Hist>(() => ({
    past: [],
    present: boot.plots.find((p) => p.id === boot.activePlotId) ?? boot.plots[0],
    future: [],
  }))
  const [snap, setSnap] = useState<'off' | 'grid' | 'foot' | 'fine'>('grid')
  const [respectSpacing, setRespectSpacing] = useState(true)
  const [showSpacing, setShowSpacing] = useState(false)
  const [showLabels, setShowLabels] = useState(true)
  const checkpoint = useRef<Plot | null>(null)
  const presentRef = useRef(hist.present)
  presentRef.current = hist.present
  const touched = useRef(false)

  useEffect(() => {
    let cancel = false
    loadPersisted().then((data) => {
      if (cancel) return
      // A click that already moved the plot must not be replaced by the cloud copy.
      if (!touched.current) adopt(data)
      setReady(true)
    })
    return () => {
      cancel = true
    }
    // Load the account library once, after the local copy is on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!ready) return
    const nextPlots = plots.map((p) => (p.id === hist.present.id ? hist.present : p))
    savePersisted({ defaults, plots: nextPlots, templates, activePlotId: activeId })
  }, [ready, defaults, plots, templates, activeId, hist.present])

  const adopt = useCallback((data: Persisted) => {
    setDefaults(data.defaults)
    setPlots(data.plots)
    setTemplates(data.templates)
    setActiveId(data.activePlotId)
    const present = data.plots.find((p) => p.id === data.activePlotId) ?? data.plots[0]
    setHist({ past: [], present, future: [] })
  }, [])

  const replacePresent = useCallback((plot: Plot, record: boolean) => {
    touched.current = true
    const stamped = { ...plot, updatedAt: new Date().toISOString() }
    setHist((h) => {
      if (!record) return { ...h, present: stamped }
      return { past: [...h.past, h.present].slice(-80), present: stamped, future: [] }
    })
    setPlots((list) => list.map((p) => (p.id === stamped.id ? stamped : p)))
  }, [])

  const begin = useCallback(() => {
    checkpoint.current = structuredClone(presentRef.current)
  }, [])

  const live = useCallback((plot: Plot) => {
    replacePresent(plot, false)
  }, [replacePresent])

  const commit = useCallback(() => {
    const prev = checkpoint.current
    checkpoint.current = null
    if (!prev) return
    setHist((h) => {
      if (JSON.stringify(prev) === JSON.stringify(h.present)) return h
      return { past: [...h.past, prev].slice(-80), present: h.present, future: [] }
    })
  }, [])

  const undo = useCallback(() => {
    setHist((h) => {
      if (!h.past.length) return h
      const present = h.past[h.past.length - 1]
      setPlots((list) => list.map((p) => (p.id === present.id ? present : p)))
      return { past: h.past.slice(0, -1), present, future: [h.present, ...h.future] }
    })
  }, [])

  const redo = useCallback(() => {
    setHist((h) => {
      if (!h.future.length) return h
      const present = h.future[0]
      setPlots((list) => list.map((p) => (p.id === present.id ? present : p)))
      return { past: [...h.past, h.present], present, future: h.future.slice(1) }
    })
  }, [])

  const openPlot = useCallback((id: string) => {
    const plot = plots.find((p) => p.id === id)
    if (!plot) return
    setActiveId(id)
    setHist({ past: [], present: plot, future: [] })
  }, [plots])

  const remember = useCallback((plot: Plot) => {
    setPlots((list) => {
      const exists = list.some((p) => p.id === plot.id)
      return exists ? list.map((p) => (p.id === plot.id ? plot : p)) : [...list, plot]
    })
    setActiveId(plot.id)
    setHist({ past: [], present: plot, future: [] })
  }, [])

  const newBlank = useCallback(() => {
    remember(createPlot('Untitled session', defaults))
  }, [defaults, remember])

  const fromTemplate = useCallback((id: string) => {
    const built = BUILTIN_TEMPLATES.find((t) => t.id === id)
    if (built) {
      remember(built.build(defaults))
      return
    }
    const user = templates.find((t) => t.id === id)
    if (!user) return
    const copy = structuredClone(user.plot)
    copy.id = uid()
    copy.name = user.name
    copy.updatedAt = new Date().toISOString()
    remember(preparePlot(copy))
  }, [defaults, remember, templates])

  const duplicatePlot = useCallback(() => {
    const copy = structuredClone(presentRef.current)
    copy.id = uid()
    copy.name = `${copy.name} copy`
    remember(copy)
  }, [remember])

  const deletePlot = useCallback(() => {
    setPlots((list) => {
      const next = list.filter((p) => p.id !== presentRef.current.id)
      if (!next.length) {
        const blank = createPlot('Untitled session', defaults)
        setActiveId(blank.id)
        setHist({ past: [], present: blank, future: [] })
        return [blank]
      }
      setActiveId(next[0].id)
      setHist({ past: [], present: next[0], future: [] })
      return next
    })
  }, [defaults])

  const saveTemplate = useCallback((name: string) => {
    const plot = structuredClone(presentRef.current)
    plot.name = name
    setTemplates((list) => [...list, { id: uid(), name, plot }])
  }, [])

  const deleteTemplate = useCallback((id: string) => {
    setTemplates((list) => list.filter((t) => t.id !== id))
  }, [])

  const setPlotSpecs = useCallback((specs: InstrumentSpec[]) => {
    const plot = { ...presentRef.current, specs: specs.map(normalizeSpec) }
    replacePresent(syncLabels(plot), true)
  }, [replacePresent])

  const setGlobalDefaults = useCallback((specs: InstrumentSpec[]) => {
    setDefaults(prepareSpecs(specs.map(normalizeSpec)))
  }, [])

  const applyDefaultsToPlot = useCallback(() => {
    replacePresent({ ...presentRef.current, specs: cloneSpecs(defaults) }, true)
  }, [defaults, replacePresent])

  const warnings = useMemo(
    () => warningsFor(hist.present.placements, hist.present.specs),
    [hist.present],
  )

  return {
    plot: hist.present,
    plots,
    defaults,
    templates,
    activeId,
    canUndo: hist.past.length > 0,
    canRedo: hist.future.length > 0,
    snap,
    setSnap,
    respectSpacing,
    setRespectSpacing,
    showSpacing,
    setShowSpacing,
    showLabels,
    setShowLabels,
    warnings,
    begin,
    live,
    commit,
    undo,
    redo,
    openPlot,
    newBlank,
    fromTemplate,
    duplicatePlot,
    deletePlot,
    saveTemplate,
    deleteTemplate,
    setPlotSpecs,
    setGlobalDefaults,
    applyDefaultsToPlot,
    rename: (name: string) => replacePresent({ ...presentRef.current, name }, false),
    commitPlot: (plot: Plot) => replacePresent(plot, true),
    addPlot: remember,
    addTemplate: (template: UserTemplate) => setTemplates((list) => [...list, template]),
    adopt,
  }
}
