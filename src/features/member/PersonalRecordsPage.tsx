import { MagnifyingGlass, Medal, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { useId, useState, type FormEvent } from 'react'
import { Field, primaryBtn, SelectField } from '@/components/shared/Field'
import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import { Row, RowGroup } from '@/components/kit/RowGroup'
import { RowTag } from '@/components/shared/ListCard'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { todayIst } from '../owner/ist'
import { toast } from '@/lib/toast'
import { shortDate } from './dates'
import {
  formatPr, UNIT_LABEL, useExerciseSearch, useMyPrs, usePrActions,
  score, type ExerciseGroup, type Pr, type PrInput, type Suggestion, type Unit,
} from './pr-api'
import { WorkoutSections } from './WorkoutsPage'

const num = (s: string) => (s.trim() === '' ? null : Number(s))

/** Weight and reps, a time, or a distance: the fields follow the exercise's unit. Used to log and to edit. */
function PrForm({ unit, initial, busy, error, submitLabel, onSubmit }: {
  unit: Unit; initial?: Pr; busy: boolean; error?: string; submitLabel: string; onSubmit: (pr: PrInput) => void
}) {
  const [weight, setWeight] = useState(initial?.weight_kg?.toString() ?? '')
  const [reps, setReps] = useState(initial?.reps?.toString() ?? '')
  const [min, setMin] = useState(initial?.duration_seconds ? String(Math.floor(initial.duration_seconds / 60)) : '')
  const [sec, setSec] = useState(initial?.duration_seconds ? String(initial.duration_seconds % 60) : '')
  const [km, setKm] = useState(initial?.distance_m ? String(initial.distance_m / 1000) : '')
  const [date, setDate] = useState(initial?.achieved_on ?? todayIst())
  const [problem, setProblem] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const base = { weight_kg: null, reps: null, duration_seconds: null, distance_m: null, achieved_on: date, note: null }
    let pr: PrInput = base
    if (unit === 'WEIGHT_REPS') {
      const w = num(weight), r = num(reps)
      if ((w == null || w <= 0) && (r == null || r <= 0)) return setProblem('Enter a weight, the reps, or both.')
      pr = { ...base, weight_kg: w && w > 0 ? w : null, reps: r && r > 0 ? Math.round(r) : null }
    } else if (unit === 'TIME') {
      const s = (num(min) ?? 0) * 60 + (num(sec) ?? 0)
      if (!(s > 0)) return setProblem('Enter the time.')
      pr = { ...base, duration_seconds: Math.round(s) }
    } else {
      const d = num(km)
      if (d == null || !(d > 0)) return setProblem('Enter the distance.')
      pr = { ...base, distance_m: Math.round(d * 1000) }
    }
    setProblem('')
    onSubmit(pr)
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {unit === 'WEIGHT_REPS' && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="Weight (kg)" type="number" inputMode="decimal" min="0" step="0.5" value={weight} onChange={(e) => setWeight(e.target.value)} />
          <Field label="Reps" type="number" inputMode="numeric" min="0" step="1" value={reps} onChange={(e) => setReps(e.target.value)} />
        </div>
      )}
      {unit === 'TIME' && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="Minutes" type="number" inputMode="numeric" min="0" step="1" value={min} onChange={(e) => setMin(e.target.value)} />
          <Field label="Seconds" type="number" inputMode="numeric" min="0" max="59" step="1" value={sec} onChange={(e) => setSec(e.target.value)} />
        </div>
      )}
      {unit === 'DISTANCE' && <Field label="Distance (km)" type="number" inputMode="decimal" min="0" step="0.01" value={km} onChange={(e) => setKm(e.target.value)} />}
      <Field label="Date" type="date" max={todayIst()} value={date} onChange={(e) => setDate(e.target.value)} />
      {(problem || error) && <p role="alert" className="text-base text-[var(--danger)]">{problem || error}</p>}
      <button type="submit" disabled={busy} className={primaryBtn}>{busy ? <><Spinner />Saving…</> : submitLabel}</button>
    </form>
  )
}

/** Step 1: type a name and pick a suggestion (or add what you typed). Step 2: log the first record, or skip it. */
function AddExercise({ onDone }: { onDone: () => void }) {
  const actions = usePrActions()
  const search = useExerciseSearch()
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<Suggestion | null>(null)
  const [unit, setUnit] = useState<Unit>('WEIGHT_REPS')
  const id = useId()
  const items = search.data?.items ?? []
  const typed = text.trim()
  const exact = items.some((i) => i.name.toLowerCase() === typed.toLowerCase())

  if (picked) {
    return (
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-lg font-extrabold">{picked.name}</p>
          <p className="text-base text-muted-foreground">{[picked.muscle_group, UNIT_LABEL[picked.unit]].filter(Boolean).join(' · ')}</p>
        </div>
        <PrForm
          unit={picked.unit}
          busy={actions.add.isPending}
          error={actions.add.isError ? 'Couldn’t save. Try again.' : undefined}
          submitLabel="Save record"
          onSubmit={(pr) => actions.add.mutate({ exercise: picked, pr }, { onSuccess: onDone })}
        />
        <button type="button" disabled={actions.add.isPending} onClick={() => actions.add.mutate({ exercise: picked, pr: null }, { onSuccess: onDone })} className={btn('secondary', 'sm')}>
          Add without a record
        </button>
        <button type="button" onClick={() => setPicked(null)} className={btn('quiet', 'sm', '-ml-4')}>Pick a different exercise</button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => { e.preventDefault(); if (typed.length >= 2) search.mutate(typed) }}
        className="flex flex-col gap-2"
      >
        <label htmlFor={id} className="odl-name">Exercise</label>
        <div className="flex gap-2">
          <input id={id} value={text} onChange={(e) => setText(e.target.value)} maxLength={60} placeholder="Bench press, running, plank…" className="odl-input min-w-0 flex-1" />
          <button type="submit" disabled={typed.length < 2 || search.isPending} aria-label="Search exercises" className={btn('primary', 'icon')}>
            {search.isPending ? <Spinner /> : <MagnifyingGlass size={20} weight="fill" aria-hidden="true" />}
          </button>
        </div>
      </form>
      {search.isError && <p role="alert" className="text-base text-[var(--danger)]">{search.error.message}</p>}
      {search.data?.note && <p className="text-base text-muted-foreground">{search.data.note}</p>}
      {search.data && items.length === 0 && <p className="text-base text-muted-foreground">No match</p>}
      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((s) => (
            <li key={`${s.exercise_id ?? 'new'}-${s.name}`}>
              <button type="button" onClick={() => setPicked(s)} className="flex min-h-12 w-full items-center gap-3 rounded-[var(--radius-lg)] border bg-card px-4 text-left">
                <span className="min-w-0 flex-1 truncate font-semibold">{s.name}</span>
                {s.muscle_group && <RowTag>{s.muscle_group}</RowTag>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {typed.length >= 2 && !exact && (
        <div className="flex flex-col gap-4 rounded-[var(--radius-lg)] border border-dashed p-4">
          <p className="font-semibold">Add “{typed}” as your own</p>
          <SelectField label="Measured in" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            {(Object.keys(UNIT_LABEL) as Unit[]).map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}
          </SelectField>
          <button type="button" onClick={() => setPicked({ name: typed, muscle_group: null, unit, exercise_id: null })} className={btn('secondary', 'sm')}>
            <Plus size={16} weight="bold" className="mr-2 inline" aria-hidden="true" />Use “{typed}”
          </button>
        </div>
      )}
    </div>
  )
}

/** One exercise's records: log a new one, or edit an old one. */
function ExerciseDetail({ g, onLog, onEdit }: { g: ExerciseGroup; onLog: () => void; onEdit: (p: Pr) => void }) {
  const { exercise, best, prs } = g
  return (
    <div className="flex flex-col gap-4">
      {prs.length === 0 ? <p className="text-base text-muted-foreground">No record yet</p> : (
        <ul className="flex flex-col gap-2">
          {prs.map((p) => (
            <li key={p.id} className="kit-tone-ink kit-card flex min-h-16 items-center gap-3 rounded-[var(--radius-md)] px-4 py-2 text-base">
              <span className="min-w-0 flex-1"><span className="block font-bold">{formatPr(exercise.unit, p)}</span><span className="kit-note block">{shortDate(p.achieved_on)}</span></span>
              {p.id === best?.id && <RowTag tone="good">Best</RowTag>}
              <button type="button" onClick={() => onEdit(p)} aria-label={`Edit ${formatPr(exercise.unit, p)} on ${shortDate(p.achieved_on)}`} className={btn('quiet', 'icon')}>
                <PencilSimple size={18} weight="fill" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onLog} className={btn('primary', 'cta', 'w-full')}>
        <Plus size={20} weight="bold" aria-hidden="true" />Add record
      </button>
    </div>
  )
}

/** The newest record as the one big block. */
function Latest({ list, onOpen }: { list: ExerciseGroup[]; onOpen: (g: ExerciseGroup) => void }) {
  const [latest] = list.flatMap((g) => g.prs.map((p) => ({ g, p }))).sort((a, b) => b.p.achieved_on.localeCompare(a.p.achieved_on))
  if (!latest) return null
  const { g, p } = latest
  const unit = g.exercise.unit
  const s = p.duration_seconds ?? 0
  const [figure, word] = unit === 'TIME' ? [s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s), s >= 60 ? 'min' : 's']
    : unit === 'DISTANCE' ? [String(+((p.distance_m ?? 0) / 1000).toFixed(2)), 'km']
      : p.weight_kg ? [String(p.weight_kg), 'kg'] : [String(p.reps ?? 0), 'reps']
  const reps = unit === 'WEIGHT_REPS' && p.weight_kg && p.reps ? `${p.reps} reps, ` : ''
  return <Block tone="orange" size="hero" icon={Medal} label={g.exercise.name} figure={figure} unit={word} note={`${reps}${shortDate(p.achieved_on)}`} onOpen={() => onOpen(g)} />
}

export default function PersonalRecordsPage() {
  const query = useMyPrs()
  const actions = usePrActions()
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [logging, setLogging] = useState<ExerciseGroup | null>(null)
  const [editing, setEditing] = useState<{ g: ExerciseGroup; pr: Pr } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const closeEdit = () => { setEditing(null); setConfirmDelete(false) }
  const list = query.data ?? []
  const opened = list.find((g) => g.exercise.id === openId)
  // One card for each muscle group, so no list runs long.
  const groups = [...new Set(list.map((g) => g.exercise.muscle_group ?? 'Other'))]
  const open = (g: ExerciseGroup) => setOpenId(g.exercise.id)
  return (
    <div className="lg:max-w-5xl max-lg:[&>header>div:first-child]:pr-[var(--bell-room,3.5rem)]">
      <PageHead title="Records" tabs={<WorkoutSections />} actions={[{ label: 'Add exercise', Icon: Plus, onClick: () => setAdding(true) }]} />
      {query.isError ? (
        <div role="alert" className="kit-tone-ink kit-card flex flex-col items-start gap-3 rounded-[var(--radius-lg)] p-4">
          <p className="text-base font-semibold">Couldn’t load. Try again.</p>
          <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'lg')}>Try again</button>
        </div>
      ) : query.isPending ? <Block tone="orange" size="hero" label="Latest record" loading />
        : list.length === 0 ? (
          <Block tone="orange" size="hero" label="No records yet" icon={Medal} action={{ label: 'Add exercise', Icon: Plus, onClick: () => setAdding(true) }} />
        ) : (
          <div className="flex flex-col gap-2">
            <Latest list={list} onOpen={open} />
            <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-2">
              {groups.map((name) => {
                const mine = list.filter((g) => (g.exercise.muscle_group ?? 'Other') === name)
                return (
                  <RowGroup key={name} title={name} count={mine.length}>
                    {mine.map((g) => <Row key={g.exercise.id} title={g.exercise.name} line={g.best ? `Best ${formatPr(g.exercise.unit, g.best)}` : 'No record yet'} icon={Medal} onClick={() => open(g)} />)}
                  </RowGroup>
                )
              })}
            </div>
          </div>
        )}

      <Sheet open={!!opened} onClose={() => setOpenId(null)} title={opened?.exercise.name ?? ''}>
        {opened && <ExerciseDetail g={opened} onLog={() => setLogging(opened)} onEdit={(pr) => setEditing({ g: opened, pr })} />}
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add exercise"><AddExercise onDone={() => setAdding(false)} /></Sheet>
      <Sheet open={!!logging} onClose={() => setLogging(null)} title={logging ? `New record · ${logging.exercise.name}` : ''}>
        {logging && (
          <PrForm unit={logging.exercise.unit} busy={actions.log.isPending} error={actions.log.isError ? 'Couldn’t save. Try again.' : undefined} submitLabel="Save record"
            onSubmit={(pr) => actions.log.mutate({ exerciseId: logging.exercise.id, pr }, { onSuccess: () => {
              const { unit } = logging.exercise
              const beaten = !!logging.best && score(unit, pr) > score(unit, logging.best)
              toast({ tone: 'done', title: beaten ? 'New record' : 'Record saved', body: beaten ? formatPr(unit, pr) : undefined })
              setLogging(null)
            } })} />
        )}
      </Sheet>
      <Sheet open={!!editing} onClose={closeEdit} title={editing ? `Edit record · ${editing.g.exercise.name}` : ''}>
        {editing && (
          <div className="flex flex-col gap-4">
            <PrForm unit={editing.g.exercise.unit} initial={editing.pr} busy={actions.edit.isPending} error={actions.edit.isError ? 'Couldn’t save. Try again.' : undefined} submitLabel="Save changes"
              onSubmit={(pr) => actions.edit.mutate({ id: editing.pr.id, pr }, { onSuccess: closeEdit })} />
            {!confirmDelete ? (
              <button type="button" onClick={() => setConfirmDelete(true)} className={btn('danger', 'sm')}>
                <Trash size={18} weight="fill" aria-hidden="true" />Delete record
              </button>
            ) : (
              <button type="button" disabled={actions.remove.isPending} onClick={() => actions.remove.mutate(editing.pr.id, { onSuccess: closeEdit })} className={btn('dangerSolid', 'sm')}>
                {actions.remove.isPending ? <><Spinner />Deleting…</> : 'Tap again to delete'}
              </button>
            )}
          </div>
        )}
      </Sheet>
    </div>
  )
}
