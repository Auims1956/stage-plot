import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { isDesk } from './desks'
import { fixSpacing } from './fixSpacing'
import { stageFrame, toWorld } from './geometry'
import { conductorOf } from './geometry'
import {
  addPlayer,
  addSection,
  arrangeArc,
  deletePlacements,
  duplicatePlacements,
  finishGesture,
  movePlacements,
  pairIntoStands,
  partnerIds,
  patchMany,
  patchPlacement,
  reaim,
  setRotation,
  ungroupDesk,
  unpair,
  withStage,
} from './model'
import { authLogin, authLogout, authMe, authRegister, getLibrary, putLibrary, setCloudSync, type Account } from './api'
import { AccountDialog, ImportDialog } from './components/AccountDialog'
import { bundleOf, localHasWork, mergeLibraries, normalizePersisted, parseBundle, preparePlot, prepareSpecs, readLocal } from './storage'
import type { Plot } from './types'
import { uid } from './types'
import { usePlotStore } from './usePlot'
import { StageCanvas, type View } from './components/StageCanvas'
import { clampZoom, zoomAt } from './zoom'
import {
  AddDialog,
  HelpDialog,
  Inspector,
  LibraryDialog,
  Palette,
  SettingsDialog,
  Toolbar,
} from './components/Panels'
import { download, exportPdf, exportPng, exportSvgFile } from './exportPlot'

type Dialog = null | 'settings' | 'library' | 'add' | 'help' | 'account'

export default function App() {
  const store = usePlotStore()
  const svgRef = useRef<SVGSVGElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ px: 12, panX: 90, panY: 28 })
  const [selected, setSelected] = useState<string[]>([])
  const [spaceDown, setSpaceDown] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [addId, setAddId] = useState('violin')
  const [toast, setToast] = useState('')
  const narrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 980px)').matches
  const [showPalette, setShowPalette] = useState(!narrow)
  const [showInspector, setShowInspector] = useState(!narrow)
  const [account, setAccount] = useState<Account | null>(null)
  const [offerImport, setOfferImport] = useState(false)
  const remoteHadData = useRef(false)
  const [exportSpacing, setExportSpacing] = useState(false)
  const ghost = useRef<{ id: string; x: number; y: number } | null>(null)
  const [, bump] = useState(0)
  const plot = store.plot

  function fit() {
    const box = wrapRef.current?.getBoundingClientRect()
    if (!box || box.width < 40 || box.height < 40) return
    const frame = stageFrame(plot.stage)
    const drawW = frame.width + 5
    const drawH = frame.height + 8
    const px = clampZoom(Math.min((box.width - 28) / drawW, (box.height - 28) / drawH))
    setView({
      px,
      panX: (box.width - frame.width * px) / 2 + 1.6 * px,
      panY: (box.height - frame.height * px) / 2,
    })
  }

  useEffect(() => {
    authMe().then((me) => setAccount(me))
  }, [])

  async function signedIn(user: Account) {
    setAccount(user)
    setDialog(null)
    const remote = await getLibrary()
    const local = readLocal()
    const offered = localStorage.getItem(`nms-import-offered:${user.id}`)
    remoteHadData.current = !remote.empty && !!remote.data
    if (!offered && localHasWork(local)) {
      localStorage.setItem(`nms-import-offered:${user.id}`, '1')
      setOfferImport(true)
      if (remoteHadData.current && remote.data) store.adopt(normalizePersisted(remote.data))
      return
    }
    if (!remote.empty && remote.data) {
      setCloudSync(true)
      store.adopt(normalizePersisted(remote.data))
    } else {
      setCloudSync(true)
    }
  }

  async function uploadLocal() {
    const local = readLocal()
    const remote = await getLibrary()
    const merged = !remote.empty && remote.data ? mergeLibraries(normalizePersisted(remote.data), local) : local
    await putLibrary(merged)
    setCloudSync(true)
    store.adopt(normalizePersisted(merged))
    setOfferImport(false)
    setDialog(null)
    note('Plots saved to this account')
  }

  useEffect(() => {
    fit()
    // Fit when the active plot changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plot.id])

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return
      if (event.code === 'Space') {
        event.preventDefault()
        setSpaceDown(true)
      }
      const step = event.shiftKey || store.snap === 'fine' ? 0.5 : store.snap === 'foot' ? 1 : store.snap === 'grid' ? plot.stage.grid || 1 : 0.5
      const nudge = (dx: number, dy: number) => {
        if (!selected.length) return
        event.preventDefault()
        const ids = partnerIds(plot.placements, selected)
        store.begin()
        store.live(finishGesture(movePlacements(plot, ids, dx, dy), ids, 0, false))
        store.commit()
      }
      if (event.key === 'ArrowLeft') nudge(-step, 0)
      if (event.key === 'ArrowRight') nudge(step, 0)
      if (event.key === 'ArrowUp') nudge(0, step)
      if (event.key === 'ArrowDown') nudge(0, -step)
      if (event.key === 'Escape') setSelected([])
      if ((event.key === 'Delete' || event.key === 'Backspace' || event.key === 'Enter' || event.key === 'NumpadEnter') && selected.length) {
        event.preventDefault()
        change(deletePlacements(plot, selected))
        setSelected([])
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd') {
        event.preventDefault()
        const result = duplicatePlacements(plot, selected)
        change(result.plot)
        setSelected(result.ids)
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) store.redo()
        else store.undo()
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        store.redo()
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        setSelected(plot.placements.map((p) => p.id))
      }
      if (event.key === '[' || event.key === ']') {
        const delta = event.key === ']' ? 15 : -15
        let next = plot
        for (const id of selected) {
          const player = next.placements.find((p) => p.id === id)
          if (!player) continue
          next = setRotation(next, id, player.rotation + delta, true)
        }
        change(next)
      }
    }
    const up = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpaceDown(false)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  })

  function change(next: Plot) {
    store.begin()
    store.live(next)
    store.commit()
  }

  function note(text: string) {
    setToast(text)
    window.setTimeout(() => setToast(''), 2400)
  }

  function placedInstrument(id: string): { instrumentId: string; figure?: 'female' } {
    if (id === 'violin-female') return { instrumentId: 'violin', figure: 'female' }
    return { instrumentId: id }
  }

  function smartAdd(id: string) {
    const placed = placedInstrument(id)
    const conductor = conductorOf(plot.placements)
    const n = plot.placements.filter((p) => p.instrumentId === placed.instrumentId).length
    const angle = ((-48 + (n % 7) * 9) * Math.PI) / 180
    const radius = 9 + Math.floor(n / 7) * (plot.specs.find((s) => s.id === placed.instrumentId)?.depth.value ?? 4)
    const x = (conductor?.x ?? plot.stage.width / 2) + Math.sin(angle) * radius
    const y = (conductor?.y ?? 3) + Math.cos(angle) * radius
    const next = addPlayer(plot, placed.instrumentId, x, y, undefined, placed.figure)
    const created = next.placements[next.placements.length - 1]
    change(finishGesture(next, [created.id], store.snap === 'off' ? 0 : store.snap === 'fine' ? plot.stage.grid / 4 : plot.stage.grid, store.respectSpacing))
    setSelected([created.id])
  }

  function onPaletteDrag(id: string, event: ReactPointerEvent<HTMLButtonElement>) {
    event.preventDefault()
    ghost.current = { id, x: event.clientX, y: event.clientY }
    bump((n) => n + 1)
    event.currentTarget.setPointerCapture(event.pointerId)
    const move = (ev: PointerEvent) => {
      if (!ghost.current) return
      ghost.current = { ...ghost.current, x: ev.clientX, y: ev.clientY }
      bump((n) => n + 1)
    }
    const up = (ev: PointerEvent) => {
      const dragging = ghost.current
      ghost.current = null
      bump((n) => n + 1)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      if (!dragging || !svgRef.current) return
      const rect = svgRef.current.getBoundingClientRect()
      if (ev.clientX < rect.left || ev.clientX > rect.right || ev.clientY < rect.top || ev.clientY > rect.bottom) return
      const frame = stageFrame(plot.stage)
      const lx = (ev.clientX - rect.left - view.panX) / view.px
      const ly = (ev.clientY - rect.top - view.panY) / view.px
      const world = toWorld(frame, lx, ly)
      const placed = dragging.id === 'violin-female' ? { instrumentId: 'violin' as const, figure: 'female' as const } : { instrumentId: dragging.id }
      const next = addPlayer(plot, placed.instrumentId, world.x, world.y, undefined, placed.figure)
      const created = next.placements[next.placements.length - 1]
      const step = ev.altKey || store.snap === 'off' ? 0 : store.snap === 'fine' ? plot.stage.grid / 4 : plot.stage.grid
      change(finishGesture(next, [created.id], step, store.respectSpacing && !ev.altKey))
      setSelected([created.id])
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  async function onExport(kind: 'png' | 'pdf' | 'svg') {
    try {
      if (kind === 'png') await exportPng(plot, exportSpacing)
      if (kind === 'pdf') await exportPdf(plot, exportSpacing)
      if (kind === 'svg') exportSvgFile(plot, exportSpacing)
      note(`Exported ${kind.toUpperCase()}`)
    } catch (error) {
      note(error instanceof Error ? error.message : 'Export failed')
    }
  }

  function onImport(file: File) {
    file.text().then((text) => {
      try {
        const bundle = parseBundle(text)
        if (bundle.defaults?.length) store.setGlobalDefaults(prepareSpecs(bundle.defaults))
        for (const incoming of bundle.plots ?? []) {
          const copy = preparePlot(structuredClone(incoming))
          copy.id = uid()
          store.addPlot(copy)
        }
        for (const template of bundle.templates ?? []) {
          store.addTemplate({ ...template, id: uid(), plot: preparePlot(template.plot) })
        }
        note('Imported')
        setDialog(null)
      } catch (error) {
        note(error instanceof Error ? error.message : 'Import failed')
      }
    })
  }

  const players = plot.placements.reduce((count, placement) => {
    if (placement.instrumentId === 'conductor-unit') return count
    return count + (isDesk(placement.instrumentId) ? 2 : 1)
  }, 0)
  const tight = store.warnings.length

  return (
    <div className="app">
      <Toolbar
        name={plot.name}
        onName={store.rename}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        onUndo={store.undo}
        onRedo={store.redo}
        snap={store.snap}
        onSnap={store.setSnap}
        showSpacing={store.showSpacing}
        onSpacing={() => store.setShowSpacing(!store.showSpacing)}
        respect={store.respectSpacing}
        onRespect={() => store.setRespectSpacing(!store.respectSpacing)}
        zoom={view.px}
        onZoom={(px) => {
          const box = wrapRef.current?.getBoundingClientRect()
          if (!box) {
            setView({ ...view, px: clampZoom(px) })
            return
          }
          setView(zoomAt(view, px, box.width / 2, box.height / 2))
        }}
        onFit={fit}
        onExport={onExport}
        onDialog={setDialog}
        accountLabel={account ? account.email : 'Sign in'}
        onAccount={() => setDialog('account')}
      />
      <div className="mobile-toggles">
        <button type="button" onClick={() => setShowPalette((v) => !v)}>Instruments</button>
        <button type="button" onClick={() => setShowInspector((v) => !v)}>Stage</button>
        <label className="check">
          <input type="checkbox" checked={exportSpacing} onChange={(e) => setExportSpacing(e.target.checked)} />
          Include spacing on export
        </label>
      </div>
      <div className="workspace">
        {showPalette && (
          <Palette
            specs={plot.specs}
            onAdd={(id) => {
              setAddId(id)
              smartAdd(id)
            }}
            onDrag={onPaletteDrag}
          />
        )}
        <div className="canvas-wrap" ref={wrapRef}>
          <StageCanvas
            svgRef={svgRef}
            plot={plot}
            view={view}
            setView={setView}
            selected={selected}
            setSelected={setSelected}
            showSpacing={store.showSpacing}
            showLabels={store.showLabels}
            warnings={store.warnings}
            snapMode={store.snap}
            respectSpacing={store.respectSpacing}
            onBegin={store.begin}
            onLive={store.live}
            onCommit={store.commit}
            spaceDown={spaceDown}
          />
        </div>
        {showInspector && (
          <Inspector
            plot={plot}
            selected={selected}
            onPatch={(id, patch) => {
              const next = patch.faceConductor ? reaim(patchPlacement(plot, id, patch), [id]) : patchPlacement(plot, id, patch)
              change(next)
            }}
            onPatchMany={(ids, patch) => change(patchMany(plot, ids, patch))}
            onDelete={() => {
              change(deletePlacements(plot, selected))
              setSelected([])
            }}
            onDuplicate={() => {
              const result = duplicatePlacements(plot, selected)
              change(result.plot)
              setSelected(result.ids)
            }}
            onReaim={(ids) => change(reaim(plot, ids))}
            onPair={() => change(pairIntoStands(plot, selected))}
            onUnpair={() => change(unpair(plot, selected))}
            onUngroup={() => {
              const desk = selected.find((id) => plot.placements.some((p) => p.id === id))
              if (!desk) return
              const result = ungroupDesk(plot, desk)
              change(result.plot)
              setSelected(result.ids)
            }}
            onArc={(radius, start, end) => change(arrangeArc(plot, selected, radius, start, end))}
            onStage={(patch) => change(withStage(plot, { ...plot.stage, ...patch }))}
            onTitle={(patch) => change({ ...plot, title: { ...plot.title, ...patch } })}
            onRiser={(id, patch) =>
              change({
                ...plot,
                stage: {
                  ...plot.stage,
                  risers: plot.stage.risers.map((r) => (r.id === id ? { ...r, ...patch } : r)),
                },
              })
            }
            onRemoveRiser={(id) =>
              change({ ...plot, stage: { ...plot.stage, risers: plot.stage.risers.filter((r) => r.id !== id) } })
            }
            onLabel={(id, text) =>
              change({ ...plot, labels: plot.labels.map((l) => (l.id === id ? { ...l, text, kind: 'text' } : l)) })
            }
            onDeleteLabel={(id) => {
              const label = plot.labels.find((l) => l.id === id)
              change({
                ...plot,
                labels: plot.labels.filter((l) => l.id !== id),
                hiddenSections: label?.section ? [...plot.hiddenSections, label.section] : plot.hiddenSections,
              })
              setSelected([])
            }}
            onRestoreSpacing={() => {
              const scope = selected.length
                ? `${selected.length} selected player${selected.length === 1 ? '' : 's'}`
                : 'everyone on the plot'
              const ok = window.confirm(
                `Snap ${scope} onto the studio spacing? Each section keeps its place, order, and facing, and you can undo this.`,
              )
              if (!ok) return
              const fixed = fixSpacing(plot, selected)
              change(fixed.plot)
              setSelected(fixed.movedIds)
              const movedPlayers = fixed.movedIds.reduce((sum, id) => {
                const placement = fixed.plot.placements.find((item) => item.id === id)
                if (!placement || placement.instrumentId === 'conductor-unit') return sum
                return sum + (isDesk(placement.instrumentId) ? 2 : 1)
              }, 0)
              note(movedPlayers ? `Moved ${movedPlayers}. Spacing clear` : 'Spacing clear')
            }}
          />
        )}
      </div>
      <footer className="statusbar">
        <span>
          {plot.stage.units === 'm'
            ? `${(plot.stage.width * 0.3048).toFixed(2)} × ${(plot.stage.depth * 0.3048).toFixed(2)} m`
            : `${plot.stage.width} × ${plot.stage.depth} ft`}
        </span>
        <span>Grid {plot.stage.grid} ft</span>
        <span>{players} players</span>
        <span>{tight ? `${tight} closer than minimum` : 'Spacing clear'}</span>
        <span>{toast}</span>
      </footer>
      {ghost.current && (
        <div className="ghost" style={{ left: ghost.current.x + 8, top: ghost.current.y + 8 }}>
          {plot.specs.find((s) => s.id === ghost.current?.id)?.name}
        </div>
      )}
      {dialog === 'settings' && (
        <SettingsDialog
          plot={plot}
          defaults={store.defaults}
          onClose={() => setDialog(null)}
          onPlot={store.setPlotSpecs}
          onDefaults={store.setGlobalDefaults}
          onApplyDefaults={store.applyDefaultsToPlot}
        />
      )}
      {dialog === 'library' && (
        <LibraryDialog
          plots={store.plots}
          templates={store.templates}
          activeId={store.activeId}
          onOpen={(id) => {
            store.openPlot(id)
            setSelected([])
            setDialog(null)
          }}
          onNew={() => {
            store.newBlank()
            setDialog(null)
          }}
          onDuplicate={() => {
            store.duplicatePlot()
            setDialog(null)
          }}
          onDelete={() => {
            store.deletePlot()
            setDialog(null)
          }}
          onTemplate={(id) => {
            store.fromTemplate(id)
            setSelected([])
            setDialog(null)
          }}
          onSaveTemplate={(name) => {
            store.saveTemplate(name)
            note('Template saved')
          }}
          onDeleteTemplate={store.deleteTemplate}
          onExportJson={(everything) => {
            const bundle = bundleOf(
              { defaults: store.defaults, plots: store.plots, templates: store.templates, activePlotId: plot.id },
              everything ? undefined : plot,
            )
            download(`${plot.name || 'stage-plots'}.json`, new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' }))
          }}
          onImport={onImport}
          onSavePlot={() => note('Plot saved in this browser')}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'add' && (
        <AddDialog
          specs={plot.specs}
          initialId={addId}
          onClose={() => setDialog(null)}
          onAdd={(instrumentId, section, count, layout, gap) => {
            const conductor = conductorOf(plot.placements)
            change(
              addSection(plot, {
                instrumentId,
                section,
                count,
                layout,
                x: layout === 'arc' ? (conductor?.x ?? plot.stage.width / 2) : 8,
                y: layout === 'arc' ? (conductor?.y ?? 3) : 12,
                radius: 14,
                centerDeg: -40,
                gap,
              }),
            )
          }}
        />
      )}
      {dialog === 'help' && <HelpDialog onClose={() => setDialog(null)} />}
      {dialog === 'account' && (
        <AccountDialog
          account={account}
          onClose={() => setDialog(null)}
          onLogin={async (email, password) => {
            await signedIn(await authLogin(email, password))
          }}
          onRegister={async (email, password) => {
            await signedIn(await authRegister(email, password))
          }}
          onLogout={async () => {
            await authLogout()
            setAccount(null)
            setCloudSync(false)
            setDialog(null)
            note('Signed out. This browser keeps its own copy.')
          }}
          onUpload={uploadLocal}
        />
      )}
      {offerImport && (
        <ImportDialog
          onUpload={uploadLocal}
          onSkip={() => {
            setOfferImport(false)
            if (remoteHadData.current) setCloudSync(true)
          }}
        />
      )}
    </div>
  )
}
