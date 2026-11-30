import { useState, type PointerEvent } from 'react'
import { iconDataUrl, iconMeta } from '../icons/library'
import { specOf } from '../geometry'
import {
  addRiser,
  defaultSection,
  normalizeSpec,
  resetSpecsToFactory,
  sectionStats,
} from '../model'
import type { InstrumentSpec, Placement, Plot, UserTemplate } from '../types'
import { PRODUCT_NAME } from '../brand'
import { isDesk } from '../desks'
import { familyOf } from '../spacingRules'
import { BUILTIN_TEMPLATES } from '../templates'
import { ZOOM_BASE } from '../zoom'

const GROUPS: [InstrumentSpec['category'], string][] = [
  ['strings', 'Strings'],
  ['woodwinds', 'Woodwinds'],
  ['brass', 'Brass'],
  ['percussion', 'Percussion'],
  ['keyboards', 'Harp & keyboards'],
  ['other', 'Stands & conductor'],
]

export function Toolbar({
  name,
  onName,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  snap,
  onSnap,
  showSpacing,
  onSpacing,
  respect,
  onRespect,
  zoom,
  onZoom,
  onFit,
  onExport,
  onDialog,
  accountLabel,
  onAccount,
}: {
  name: string
  onName: (name: string) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  snap: 'off' | 'grid' | 'foot' | 'fine'
  onSnap: (snap: 'off' | 'grid' | 'foot' | 'fine') => void
  showSpacing: boolean
  onSpacing: () => void
  respect: boolean
  onRespect: () => void
  zoom: number
  onZoom: (zoom: number) => void
  onFit: () => void
  onExport: (kind: 'png' | 'pdf' | 'svg') => void
  onDialog: (dialog: 'settings' | 'library' | 'add' | 'help') => void
  accountLabel: string
  onAccount: () => void
}) {
  return (
    <header className="topbar">
      <div className="brand">
        <strong>{PRODUCT_NAME}</strong>
        <span>Stage plots</span>
      </div>
      <input className="plot-name" value={name} onChange={(e) => onName(e.target.value)} aria-label="Plot name" title="Plot name. Renaming is saved with the plot." />
      <div className="tools">
        <button type="button" onClick={onUndo} disabled={!canUndo} title="Undo">Undo</button>
        <button type="button" onClick={onRedo} disabled={!canRedo} title="Redo">Redo</button>
        <label className="inline">
          Snap
          <select value={snap} onChange={(e) => onSnap(e.target.value as 'off' | 'grid' | 'foot' | 'fine')}>
            <option value="off">Off</option>
            <option value="grid">Grid</option>
            <option value="foot">1 ft</option>
            <option value="fine">6 in</option>
          </select>
        </label>
        <button type="button" className={showSpacing ? 'on' : ''} onClick={onSpacing}>Spacing</button>
        <button type="button" className={respect ? 'on' : ''} onClick={onRespect}>Respect gaps</button>
        <button type="button" onClick={() => onZoom(zoom / 1.15)} aria-label="Zoom out" title="Zoom out">−</button>
        <span className="zoom" title="Zoom">{Math.round((zoom / ZOOM_BASE) * 100)}%</span>
        <button type="button" onClick={() => onZoom(zoom * 1.15)} aria-label="Zoom in" title="Zoom in">+</button>
        <button type="button" onClick={onFit} title="Fit the stage in the window">Fit stage</button>
        <button type="button" onClick={() => onDialog('add')}>Add section</button>
        <button type="button" onClick={() => onDialog('library')}>Open…</button>
        <button type="button" onClick={() => onDialog('settings')}>Sizes</button>
        <details className="export">
          <summary>Export</summary>
          <button type="button" onClick={() => onExport('png')}>PNG</button>
          <button type="button" onClick={() => onExport('pdf')}>PDF</button>
          <button type="button" onClick={() => onExport('svg')}>SVG</button>
        </details>
        <button type="button" onClick={onAccount}>{accountLabel}</button>
        <button type="button" onClick={() => onDialog('help')}>?</button>
      </div>
    </header>
  )
}

export function Palette({
  specs,
  onAdd,
  onDrag,
}: {
  specs: InstrumentSpec[]
  onAdd: (id: string) => void
  onDrag: (id: string, event: PointerEvent<HTMLButtonElement>) => void
}) {
  return (
    <aside className="palette">
      <p className="hint">Drag onto the stage, or press + to drop one near the conductor.</p>
      {GROUPS.map(([category, label]) => (
        <section key={category}>
          <h2>{label}</h2>
          {specs.filter((s) => s.category === category).map((spec) => (
            <div className="swatch" key={spec.id}>
              <button type="button" className="drag" onPointerDown={(e) => onDrag(spec.id, e)} title={`Drag ${spec.name}`}>
                <Thumb id={spec.id} />
                <span>{spec.name}</span>
              </button>
              <button type="button" className="plus" onClick={() => onAdd(spec.id)} aria-label={`Add ${spec.name}`}>+</button>
            </div>
          ))}
        </section>
      ))}
    </aside>
  )
}

function Thumb({ id }: { id: string }) {
  const player = deskPlayerId(id)
  const meta = iconMeta(player ?? id)
  const href = iconDataUrl(player ?? id)
  if (!meta || !href) return <span className="zone-thumb" />
  if (player) {
    return (
      <span className="desk-thumb" aria-hidden="true">
        <img src={href} alt="" />
        <img src={href} alt="" />
      </span>
    )
  }
  return <img src={href} alt="" className="thumb" />
}

function deskPlayerId(id: string): string | undefined {
  if (id === 'violin-desk') return 'violin'
  if (id === 'viola-desk') return 'viola'
  if (id === 'cello-desk') return 'cello'
  return undefined
}

export function Inspector({
  plot,
  selected,
  onPatch,
  onPatchMany,
  onDelete,
  onDuplicate,
  onReaim,
  onPair,
  onUnpair,
  onUngroup,
  onArc,
  onStage,
  onTitle,
  onRiser,
  onRemoveRiser,
  onLabel,
  onDeleteLabel,
  onRestoreSpacing,
}: {
  plot: Plot
  selected: string[]
  onPatch: (id: string, patch: Partial<Placement>) => void
  onPatchMany: (ids: string[], patch: Partial<Placement>) => void
  onDelete: () => void
  onDuplicate: () => void
  onReaim: (ids: string[] | 'all') => void
  onPair: () => void
  onUnpair: () => void
  onUngroup: () => void
  onArc: (radius: number, start: number, end: number) => void
  onStage: (patch: Partial<Plot['stage']>) => void
  onTitle: (patch: Partial<Plot['title']>) => void
  onRiser: (id: string, patch: Partial<Plot['stage']['risers'][number]>) => void
  onRemoveRiser: (id: string) => void
  onLabel: (id: string, text: string) => void
  onDeleteLabel: (id: string) => void
  onRestoreSpacing: () => void
}) {
  const players = plot.placements.filter((p) => selected.includes(p.id))
  const one = players.length === 1 ? players[0] : undefined
  const label = plot.labels.find((l) => selected.includes(l.id))
  const riser = plot.stage.risers.find((r) => selected.includes(r.id))
  const [radius, setRadius] = useState(14)
  const [start, setStart] = useState(-55)
  const [end, setEnd] = useState(-15)
  return (
    <aside className="inspector">
      {one && (
        <section>
          <h2>{specOf(plot.specs, one.instrumentId).name}</h2>
          {one.instrumentId !== 'conductor-unit' && (
            <label>Section
              <input value={one.section} onChange={(e) => onPatch(one.id, { section: e.target.value })} list="sections" />
            </label>
          )}
          <label>Rotation
            <input
              type="number"
              step={1}
              value={Math.round(one.rotation)}
              onChange={(e) => onPatch(one.id, { rotation: Number(e.target.value), faceConductor: false })}
            />
          </label>
          {(one.instrumentId === 'violin' || one.instrumentId === 'viola') && (
            <label>Figure
              <select
                value={one.figure === 'female' ? 'female' : 'standard'}
                onChange={(e) => onPatch(one.id, { figure: e.target.value === 'female' ? 'female' : undefined })}
              >
                <option value="standard">Standard</option>
                <option value="female">Female violin</option>
              </select>
            </label>
          )}
          {one.instrumentId !== 'conductor-unit' && (
            <label className="check">
              <input
                type="checkbox"
                checked={one.faceConductor}
                onChange={(e) => onPatch(one.id, { faceConductor: e.target.checked })}
              />
              Face the conductor
            </label>
          )}
          <p className="fine">Shift while rotating snaps to 15°. Dragging the handle turns facing off.</p>
          <div className="row-actions">
            <button type="button" onClick={() => onReaim([one.id])}>Re-aim</button>
            {one.standId && <button type="button" onClick={onUnpair}>Unpair stand</button>}
            {isDesk(one.instrumentId) && <button type="button" onClick={onUngroup}>Ungroup desk</button>}
            <button type="button" onClick={onDuplicate}>Duplicate</button>
            <button type="button" onClick={onDelete}>Delete</button>
          </div>
          {one.instrumentId === 'conductor-unit' && (
            <p className="fine">He faces the players. Everyone with “Face the conductor” on turns toward him. Delete, Backspace, and Enter remove him.</p>
          )}
          {one.instrumentId === 'percussion-area' && (
            <>
              <label>Width ft<input type="number" step={0.5} value={one.w ?? 18} onChange={(e) => onPatch(one.id, { w: Number(e.target.value) })} /></label>
              <label>Depth ft<input type="number" step={0.5} value={one.d ?? 12.5} onChange={(e) => onPatch(one.id, { d: Number(e.target.value) })} /></label>
            </>
          )}
        </section>
      )}
      {players.length > 1 && (
        <section>
          <h2>{players.length} selected</h2>
          <label>Section
            <input
              placeholder="Set section"
              onBlur={(e) => e.target.value && onPatchMany(players.map((p) => p.id), { section: e.target.value })}
            />
          </label>
          <div className="row-actions">
            <button type="button" onClick={() => onReaim(players.map((p) => p.id))}>Re-aim</button>
            <button type="button" onClick={onPair}>Pair into stands</button>
            <button type="button" onClick={onUnpair}>Unpair</button>
            <button type="button" onClick={onDuplicate}>Duplicate</button>
            <button type="button" onClick={onDelete}>Delete</button>
          </div>
          <h3>Arrange in an arc</h3>
          <label>Radius ft <Num value={radius} onChange={setRadius} /></label>
          <label>From ° <Num value={start} onChange={setStart} step={1} /></label>
          <label>To ° <Num value={end} onChange={setEnd} step={1} /></label>
          <button type="button" onClick={() => onArc(radius, start, end)}>Apply arc</button>
          <p className="fine">0° is straight upstage from the conductor. Negative is stage left.</p>
        </section>
      )}
      {label && (
        <section>
          <h2>Label</h2>
          <label>Text
            <input value={label.text} onChange={(e) => onLabel(label.id, e.target.value)} />
          </label>
          <button type="button" onClick={() => onDeleteLabel(label.id)}>Delete label</button>
        </section>
      )}
      {riser && (
        <section>
          <h2>Riser</h2>
          <label>Name <input value={riser.name} onChange={(e) => onRiser(riser.id, { name: e.target.value })} /></label>
          <label>Height in <Num value={riser.heightIn} onChange={(n) => onRiser(riser.id, { heightIn: n })} step={1} /></label>
          <label>X <Num value={round(riser.x)} onChange={(n) => onRiser(riser.id, { x: n })} /></label>
          <label>Y <Num value={round(riser.y)} onChange={(n) => onRiser(riser.id, { y: n })} /></label>
          <label>Width <Num value={round(riser.w)} onChange={(n) => onRiser(riser.id, { w: n })} /></label>
          <label>Depth <Num value={round(riser.d)} onChange={(n) => onRiser(riser.id, { d: n })} /></label>
          <button type="button" onClick={() => onRemoveRiser(riser.id)}>Remove riser</button>
        </section>
      )}
      <section>
        <h2>Stage</h2>
        <div className="unit-row">
          <button type="button" className={plot.stage.units === 'ft' ? 'on' : ''} onClick={() => onStage({ units: 'ft' })}>Feet</button>
          <button type="button" className={plot.stage.units === 'm' ? 'on' : ''} onClick={() => onStage({ units: 'm' })}>Meters</button>
        </div>
        <label>Width <Num value={show(plot.stage.width, plot.stage.units)} onChange={(n) => onStage({ width: store(n, plot.stage.units), frontWidth: plot.stage.shape === 'rectangle' ? store(n, plot.stage.units) : plot.stage.frontWidth })} /></label>
        <label>Depth <Num value={show(plot.stage.depth, plot.stage.units)} onChange={(n) => onStage({ depth: store(n, plot.stage.units) })} /></label>
        <label>Shape
          <select value={plot.stage.shape} onChange={(e) => onStage({ shape: e.target.value as Plot['stage']['shape'] })}>
            <option value="rectangle">Rectangle</option>
            <option value="trapezoid">Trapezoid front</option>
            <option value="curved">Curved front</option>
          </select>
        </label>
        {plot.stage.shape === 'trapezoid' && (
          <label>Front width <Num value={show(plot.stage.frontWidth, plot.stage.units)} onChange={(n) => onStage({ frontWidth: store(n, plot.stage.units) })} /></label>
        )}
        {plot.stage.shape === 'curved' && (
          <label>Apron curve <Num value={show(plot.stage.curve, plot.stage.units)} onChange={(n) => onStage({ curve: store(n, plot.stage.units) })} /></label>
        )}
        <label>Grid <Num value={show(plot.stage.grid, plot.stage.units)} onChange={(n) => onStage({ grid: Math.max(0.25, store(n, plot.stage.units)) })} /></label>
        <label className="check">
          <input type="checkbox" checked={plot.stage.showGrid} onChange={(e) => onStage({ showGrid: e.target.checked })} />
          Show grid
        </label>
        <button type="button" onClick={() => onStage({ risers: [...plot.stage.risers, addRiser(plot).stage.risers.at(-1)!] })}>Add riser</button>
        <div className="presets">
          <button type="button" onClick={() => onStage({ width: 40, depth: 30, frontWidth: 40 })}>40×30</button>
          <button type="button" onClick={() => onStage({ width: 52, depth: 40, frontWidth: 52 })}>52×40</button>
          <button type="button" onClick={() => onStage({ width: 80, depth: 54, frontWidth: 80 })}>80×54</button>
        </div>
      </section>
      <section>
        <h2>Session</h2>
        <label>Project <input value={plot.title.project} onChange={(e) => onTitle({ project: e.target.value })} /></label>
        <label>Studio <input value={plot.title.studio} onChange={(e) => onTitle({ studio: e.target.value })} /></label>
        <label>Date <input type="date" value={plot.title.date} onChange={(e) => onTitle({ date: e.target.value })} /></label>
        <label>Notes <input value={plot.title.notes} onChange={(e) => onTitle({ notes: e.target.value })} /></label>
      </section>
      <section>
        <h2>On this plot</h2>
        <ul className="roster">
          {sectionStats(plot).map((stat) => (
            <li key={stat.section}>
              {stat.section} × {stat.count}
              {stat.showStands ? ` · ${stat.stands} stand${stat.stands === 1 ? '' : 's'}` : ''}
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => onReaim('all')}>Re-aim everyone</button>
        <button type="button" onClick={onRestoreSpacing}>Fix spacing</button>
      </section>
      <datalist id="sections">
        {['1st Violin', '2nd Violin', 'Viola', 'Cello', 'Bass', 'Flute', 'Oboe', 'Clarinet', 'Bassoon', 'Horn', 'Trumpet', 'Trombone', 'Tuba', 'Harp', 'Piano', 'Celeste', 'Timpani', 'Percussion'].map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </aside>
  )
}

function Num({ value, onChange, step = 0.5 }: { value: number; onChange: (n: number) => void; step?: number }) {
  return (
    <input
      className="num"
      type="number"
      step={step}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  )
}

function show(feet: number, unit: Plot['stage']['units']) {
  return unit === 'm' ? Math.round(feet * 0.3048 * 100) / 100 : Math.round(feet * 100) / 100
}
function store(value: number, unit: Plot['stage']['units']) {
  return unit === 'm' ? value / 0.3048 : value
}
function round(n: number) {
  return Math.round(n * 100) / 100
}

/** Stand-distance groups. Horns follow the woodwinds. Basses follow the strings. */
function standGroup(id: string): 'strings' | 'woodwinds' | 'brass' | null {
  const family = familyOf(id)
  if (family === 'strings' || family === 'basses') return 'strings'
  if (family === 'woodwinds') return 'woodwinds'
  if (family === 'brass') return 'brass'
  return null
}

export function SettingsDialog({
  plot,
  defaults,
  onClose,
  onPlot,
  onDefaults,
  onApplyDefaults,
}: {
  plot: Plot
  defaults: InstrumentSpec[]
  onClose: () => void
  onPlot: (specs: InstrumentSpec[]) => void
  onDefaults: (specs: InstrumentSpec[]) => void
  onApplyDefaults: () => void
}) {
  const [scope, setScope] = useState<'plot' | 'defaults'>('defaults')
  const specs = scope === 'plot' ? plot.specs : defaults
  const write = (next: InstrumentSpec[]) => (scope === 'plot' ? onPlot(next) : onDefaults(next))
  const update = (id: string, patch: Partial<InstrumentSpec>) => {
    write(specs.map((s) => (s.id === id ? normalizeSpec({ ...s, ...patch }) : s)))
  }
  return (
    <dialog className="sheet" open>
      <header>
        <h2>Sizes and spacing</h2>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      <p>
        These are the factory numbers from the studio spacing table.
        Amber and red marks on the plot mean a player is closer than the minimum. The drawings stay the
        same size. Violin, viola, cello, and brass chairs count as 18 in wide by 24 in deep. Woodwind, horn,
        and bass chairs count as 24 in square.
      </p>
      <div className="unit-row">
        <button type="button" className={scope === 'defaults' ? 'on' : ''} onClick={() => setScope('defaults')}>My defaults</button>
        <button type="button" className={scope === 'plot' ? 'on' : ''} onClick={() => setScope('plot')}>This plot</button>
        {scope === 'plot' && <button type="button" onClick={onApplyDefaults}>Copy my defaults onto this plot</button>}
        <button type="button" onClick={() => write(resetSpecsToFactory(specs))}>Reset all to standard</button>
      </div>
      <div className="unit-row">
        {(
          [
            ['strings', 'Strings'],
            ['woodwinds', 'Woodwinds'],
            ['brass', 'Brass'],
          ] as const
        ).map(([group, label]) => {
          const sample = specs.find((s) => standGroup(s.id) === group)
          if (!sample) return null
          return (
            <label key={group}>
              {label} stand ft
              <Num
                value={sample.standDistance}
                onChange={(n) =>
                  write(
                    specs.map((s) =>
                      standGroup(s.id) === group ? normalizeSpec({ ...s, standDistance: n }) : s,
                    ),
                  )
                }
              />
            </label>
          )
        })}
      </div>
      <p className="fine">Stand ft is from the front edge of the chair to the near edge of the stand. Strings, basses, and brass are 2 ft. Woodwinds and horns are 1.5 ft. Side and row numbers are center to center.</p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Instrument</th>
              <th>Players / stand</th>
              <th>Stand ft</th>
              <th>Side min</th>
              <th>Side</th>
              <th>Side max</th>
              <th>Row min</th>
              <th>Row</th>
              <th>Row max</th>
              <th>Area min</th>
              <th>Area max</th>
              <th>Right clear</th>
              <th>Bell back</th>
              <th>Bell right</th>
              <th>Slide</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {specs.filter((s) => !isDesk(s.id)).map((s) => (
              <tr key={s.id}>
                <th>{s.name}</th>
                <td><Num value={s.playersPerStand} step={1} onChange={(n) => update(s.id, { playersPerStand: n })} /></td>
                <td><Num value={s.standDistance} onChange={(n) => update(s.id, { standDistance: n })} /></td>
                <td><Num value={s.width.min} onChange={(n) => update(s.id, { width: { ...s.width, min: n } })} /></td>
                <td><Num value={s.width.value} onChange={(n) => update(s.id, { width: { ...s.width, value: n } })} /></td>
                <td><Num value={s.width.max} onChange={(n) => update(s.id, { width: { ...s.width, max: n } })} /></td>
                <td><Num value={s.depth.min} onChange={(n) => update(s.id, { depth: { ...s.depth, min: n } })} /></td>
                <td><Num value={s.depth.value} onChange={(n) => update(s.id, { depth: { ...s.depth, value: n } })} /></td>
                <td><Num value={s.depth.max} onChange={(n) => update(s.id, { depth: { ...s.depth, max: n } })} /></td>
                <td><Num value={s.area.min} onChange={(n) => update(s.id, { area: { ...s.area, min: n } })} /></td>
                <td><Num value={s.area.max} onChange={(n) => update(s.id, { area: { ...s.area, max: n } })} /></td>
                <td><Num value={s.extraRight} onChange={(n) => update(s.id, { extraRight: n })} /></td>
                <td><Num value={s.bellBack} onChange={(n) => update(s.id, { bellBack: n })} /></td>
                <td><Num value={s.bellRight} onChange={(n) => update(s.id, { bellRight: n })} /></td>
                <td><Num value={s.slideFront} onChange={(n) => update(s.id, { slideFront: n })} /></td>
                <td><button type="button" onClick={() => write(resetSpecsToFactory(specs, s.id))}>Reset</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="fine">{specs.find((s) => s.id === 'flute')?.notes} {specs.find((s) => s.id === 'horn')?.notes}</p>
    </dialog>
  )
}

export function LibraryDialog({
  plots,
  templates,
  activeId,
  onOpen,
  onNew,
  onDuplicate,
  onDelete,
  onTemplate,
  onSaveTemplate,
  onDeleteTemplate,
  onExportJson,
  onImport,
  onSavePlot,
  onClose,
}: {
  plots: { id: string; name: string }[]
  templates: UserTemplate[]
  activeId: string
  onOpen: (id: string) => void
  onNew: () => void
  onDuplicate: () => void
  onDelete: () => void
  onTemplate: (id: string) => void
  onSaveTemplate: (name: string) => void
  onDeleteTemplate: (id: string) => void
  onExportJson: (everything: boolean) => void
  onImport: (file: File) => void
  onSavePlot: () => void
  onClose: () => void
}) {
  const [name, setName] = useState('My template')
  return (
    <dialog className="sheet narrow" open>
      <header>
        <h2>Open…</h2>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      <p className="fine">
        A plot is the layout you are editing. It is stored in this browser as you work. A template is only a starting layout. A new plot made from a template does not change that template.
      </p>
      <h3>This plot</h3>
      <div className="row-actions">
        <button type="button" onClick={onSavePlot}>Save plot</button>
        <button type="button" onClick={onDuplicate}>Duplicate this plot</button>
        <button type="button" onClick={onDelete}>Delete this plot</button>
        <button type="button" onClick={onNew}>New empty plot</button>
      </div>
      <p className="fine">Rename the open plot in the name field at the top of the window.</p>
      <h3>Saved plots</h3>
      <ul className="roster">
        {plots.map((p) => (
          <li key={p.id}>
            <span className="name">{p.name}{p.id === activeId ? ' (open)' : ''}</span>
            <button type="button" onClick={() => onOpen(p.id)}>Open</button>
          </li>
        ))}
      </ul>
      <h3>Templates</h3>
      <label>Template name
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label="Template name" />
      </label>
      <button type="button" onClick={() => onSaveTemplate(name)}>Save as template</button>
      <p className="fine">To change a template, use New from template, edit the plot, then Save as template again. Delete template removes the old copy.</p>
      <ul className="roster">
        {BUILTIN_TEMPLATES.map((t) => (
          <li key={t.id}>
            <span className="name">{t.name}</span>
            <button type="button" onClick={() => onTemplate(t.id)}>New from template</button>
          </li>
        ))}
        {templates.map((t) => (
          <li key={t.id}>
            <span className="name">{t.name}</span>
            <button type="button" onClick={() => onTemplate(t.id)}>New from template</button>
            <button type="button" onClick={() => onDeleteTemplate(t.id)}>Delete template</button>
          </li>
        ))}
      </ul>
      <h3>JSON backup</h3>
      <div className="row-actions">
        <button type="button" onClick={() => onExportJson(false)}>Export this plot</button>
        <button type="button" onClick={() => onExportJson(true)}>Export all plots</button>
        <label className="file">
          Import JSON
          <input type="file" accept="application/json,.json" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
        </label>
      </div>
    </dialog>
  )
}

export function AddDialog({
  specs,
  initialId,
  onAdd,
  onClose,
}: {
  specs: InstrumentSpec[]
  initialId: string
  onAdd: (instrumentId: string, section: string, count: number, layout: 'row' | 'arc', gap: number) => void
  onClose: () => void
}) {
  const [id, setId] = useState(initialId)
  const spec = specOf(specs, id)
  const [section, setSection] = useState(defaultSection(spec))
  const [count, setCount] = useState(spec.playersPerStand > 1 ? 8 : 3)
  const [layout, setLayout] = useState<'row' | 'arc'>('row')
  const [gap, setGap] = useState(spec.width.value + spec.extraRight)
  return (
    <dialog className="sheet narrow" open>
      <header>
        <h2>Add a section</h2>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      <label>Instrument
        <select
          value={id}
          onChange={(e) => {
            const next = specOf(specs, e.target.value)
            setId(next.id)
            setSection(defaultSection(next))
            setGap(next.width.value + next.extraRight)
          }}
        >
          {specs.filter((s) => s.id !== 'conductor-unit').map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </label>
      <label>Section name <input value={section} onChange={(e) => setSection(e.target.value)} /></label>
      <label>Count <Num value={count} step={1} onChange={setCount} /></label>
      <label>Layout
        <select value={layout} onChange={(e) => setLayout(e.target.value as 'row' | 'arc')}>
          <option value="row">Straight rows</option>
          <option value="arc">Arc around the conductor</option>
        </select>
      </label>
      <label>Gap ft <Num value={gap} onChange={setGap} /></label>
      <p className="fine">
        {spec.playersPerStand > 1
          ? `${spec.name} uses ${spec.playersPerStand} players per stand. An odd player sits alone.`
          : 'One player per stand.'}
      </p>
      <button
        type="button"
        onClick={() => {
          onAdd(id, section, Math.max(1, Math.round(count)), layout, gap)
          onClose()
        }}
      >
        Add to stage
      </button>
    </dialog>
  )
}

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <dialog className="sheet narrow" open>
      <header>
        <h2>How to lay out a plot</h2>
        <button type="button" onClick={onClose}>Close</button>
      </header>
      <ul className="help">
        <li>Drag a player from the palette. They turn to face the conductor.</li>
        <li>Scroll or pinch to zoom toward the cursor, from 25% to 800%. The + and − buttons use the same range.</li>
        <li>Drag empty stage to pan the view. The cursor is a hand while you pan. Shift-drag empty stage to box-select. A click on empty stage clears the selection.</li>
        <li>Shift-click or Ctrl-click adds or removes one icon. Ctrl+A selects all. Esc clears the selection.</li>
        <li>Drag any selected icon and the whole group moves together. Arrow keys nudge the selection 1 inch. Shift+arrow nudges 6 inches. One group move is one undo.</li>
        <li>Drag the round handle to rotate. Hold Shift to snap to 15°.</li>
        <li>A violin, viola, or cello desk is two players on 18 in chairs with 2 ft of clear space between them, and one stand whose near edge is 2 ft in front of the chairs.</li>
        <li>Strings, basses, and brass put the stand’s near edge 2 ft in front of the chair. Woodwinds and horns put it 1.5 ft in front. The conductor, harp, and piano have no stand. The grid is 1 ft.</li>
        <li>Open… holds Save plot, Open, Save as template, New from template, and JSON backup. The plot name at the top renames the open plot.</li>
        <li>Sizes you edit under “My defaults” are used for the next plot. Reset puts the studio table back.</li>
      </ul>
    </dialog>
  )
}
