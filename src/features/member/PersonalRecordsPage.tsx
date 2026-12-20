import { CaretDown, MagnifyingGlass, Medal, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { useId, useState, type FormEvent } from 'react'
import { Field, primaryBtn, SelectField } from '@/components/shared/Field'
import { Avatar, ListCard, ListRow, RowTag } from '@/components/shared/ListCard'
import { AddAction, EmptyAdd } from '@/components/shared/ListToolbar'
import { QueryList } from '@/components/shared/QueryState'
import { Sheet } from '@/components/shared/Sheet'
import { Spinner } from '@/components/ui/spinner'
import { todayIst } from '../owner/ist'
import { shortDate } from './dates'
import {
  formatPr, UNIT_LABEL, useExerciseSearch, useMyPrs, usePrActions,
  type ExerciseGroup, type Pr, type PrInput, type Suggestion, type Unit,
} from './pr-api'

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
      {(problem || error) && <p role="alert" className="text-sm text-[var(--danger)]">{problem || error}</p>}
      <button type="submit" disabled={busy} className={primaryBtn}>{busy ? <><Spinner />Saving…</> : submitLabel}</button>
    </form>
  )
}

/** Step 1: type a name and pick a suggestion (or add what you typed). Step 2: log the first PR, or skip it. */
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
          <p className="text-sm text-muted-foreground">{[picked.muscle_group, UNIT_LABEL[picked.unit]].filter(Boolean).join(' · ')}</p>
        </div>
        <PrForm
          unit={picked.unit}
          busy={actions.add.isPending}
          error={actions.add.isError ? 'Couldn’t save. Try again.' : undefined}
          submitLabel="Save PR"
          onSubmit={(pr) => actions.add.mutate({ exercise: picked, pr }, { onSuccess: onDone })}
        />
        <button type="button" disabled={actions.add.isPending} onClick={() => actions.add.mutate({ exercise: picked, pr: null }, { onSuccess: onDone })} className="min-h-11 rounded-full border px-4 text-sm font-semibold">
          Add without a PR yet
        </button>
        <button type="button" onClick={() => setPicked(null)} className="min-h-11 text-sm font-semibold text-muted-foreground">Pick a different exercise</button>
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
          <button type="submit" disabled={typed.length < 2 || search.isPending} aria-label="Search exercises" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground disabled:opacity-50">
            {search.isPending ? <Spinner /> : <MagnifyingGlass size={20} weight="fill" aria-hidden="true" />}
          </button>
        </div>
      </form>
      {search.isError && <p role="alert" className="text-sm text-[var(--danger)]">{search.error.message}</p>}
      {search.data?.note && <p className="text-sm text-muted-foreground">{search.data.note}</p>}
      {search.data && items.length === 0 && <p className="text-sm text-muted-foreground">No match. You can add “{typed}” yourself below.</p>}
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
          <button type="button" onClick={() => setPicked({ name: typed, muscle_group: null, unit, exercise_id: null })} className="min-h-11 rounded-full border px-4 text-sm font-semibold">
            <Plus size={16} weight="bold" className="mr-2 inline" aria-hidden="true" />Use “{typed}”
          </button>
        </div>
      )}
    </div>
  )
}

function ExerciseRow({ g, onLog, onEdit }: { g: ExerciseGroup; onLog: () => void; onEdit: (p: Pr) => void }) {
  const [open, setOpen] = useState(false)
  const { exercise, best, prs } = g
  return (
    <ListRow className="!py-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="block w-full rounded-md text-left">
        <div className="flex min-h-11 items-center gap-3">
          <Avatar><Medal size={22} weight="fill" /></Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold leading-snug">{exercise.name}</p>
            <p className="mt-1 truncate text-sm text-muted-foreground">{best ? `Best ${formatPr(exercise.unit, best)}` : 'No PR yet'}</p>
          </div>
          <CaretDown size={16} weight="fill" aria-hidden="true" className={`shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-3 pl-14">
          {prs.length === 0 ? <p className="text-sm text-muted-foreground">Log your first PR for this exercise.</p> : (
            <ul className="flex flex-col">
              {prs.map((p) => (
                <li key={p.id} className="flex min-h-11 items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate"><span className="font-semibold">{formatPr(exercise.unit, p)}</span> · {shortDate(p.achieved_on)}{p.id === best?.id && <span className="ml-2"><RowTag tone="good">Best</RowTag></span>}</span>
                  <button type="button" onClick={() => onEdit(p)} aria-label={`Edit ${formatPr(exercise.unit, p)} on ${shortDate(p.achieved_on)}`} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-foreground/10">
                    <PencilSimple size={18} weight="fill" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={onLog} className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground">
            <Plus size={16} weight="bold" aria-hidden="true" />Log a PR
          </button>
        </div>
      )}
    </ListRow>
  )
}

export default function PersonalRecordsPage() {
  const query = useMyPrs()
  const actions = usePrActions()
  const [adding, setAdding] = useState(false)
  const [logging, setLogging] = useState<ExerciseGroup | null>(null)
  const [editing, setEditing] = useState<{ g: ExerciseGroup; pr: Pr } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const closeEdit = () => { setEditing(null); setConfirmDelete(false) }
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Personal records</h1>
        <AddAction label="Add exercise" onClick={() => setAdding(true)} />
      </div>
      <QueryList query={query} emptyTitle="No exercises yet" emptyHint="Add an exercise to start tracking your PRs.">
        {(list) => (
          <ListCard>
            {list.map((g) => <ExerciseRow key={g.exercise.id} g={g} onLog={() => setLogging(g)} onEdit={(pr) => setEditing({ g, pr })} />)}
          </ListCard>
        )}
      </QueryList>
      {query.data?.length === 0 && <div className="mt-4"><EmptyAdd label="Add exercise" onClick={() => setAdding(true)} /></div>}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add exercise"><AddExercise onDone={() => setAdding(false)} /></Sheet>
      <Sheet open={!!logging} onClose={() => setLogging(null)} title={logging ? `Log a PR · ${logging.exercise.name}` : ''}>
        {logging && (
          <PrForm unit={logging.exercise.unit} busy={actions.log.isPending} error={actions.log.isError ? 'Couldn’t save. Try again.' : undefined} submitLabel="Save PR"
            onSubmit={(pr) => actions.log.mutate({ exerciseId: logging.exercise.id, pr }, { onSuccess: () => setLogging(null) })} />
        )}
      </Sheet>
      <Sheet open={!!editing} onClose={closeEdit} title={editing ? `Edit PR · ${editing.g.exercise.name}` : ''}>
        {editing && (
          <div className="flex flex-col gap-4">
            <PrForm unit={editing.g.exercise.unit} initial={editing.pr} busy={actions.edit.isPending} error={actions.edit.isError ? 'Couldn’t save. Try again.' : undefined} submitLabel="Save changes"
              onSubmit={(pr) => actions.edit.mutate({ id: editing.pr.id, pr }, { onSuccess: closeEdit })} />
            {!confirmDelete ? (
              <button type="button" onClick={() => setConfirmDelete(true)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-bold text-[var(--danger)]">
                <Trash size={18} weight="fill" aria-hidden="true" />Delete this PR
              </button>
            ) : (
              <button type="button" disabled={actions.remove.isPending} onClick={() => actions.remove.mutate(editing.pr.id, { onSuccess: closeEdit })} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[var(--danger)] px-4 text-sm font-bold text-white disabled:opacity-50">
                {actions.remove.isPending ? <><Spinner />Deleting…</> : 'Tap again to delete for good'}
              </button>
            )}
          </div>
        )}
      </Sheet>
    </>
  )
}
