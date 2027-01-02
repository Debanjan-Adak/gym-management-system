import { Medal, PencilSimple, Plus, Target, Trash } from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { Field, primaryBtn } from '@/components/shared/Field'
import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import { Row } from '@/components/kit/RowGroup'
import { RowTag } from '@/components/shared/ListCard'
import { SearchField, STICKY_PAGE } from '@/components/shared/SearchField'
import { Sheet } from '@/components/shared/Sheet'
import { useUnsaved, Window } from '@/components/shared/Window'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { todayIst } from '../owner/ist'
import { useWide } from '@/lib/useWide'
import { toast } from '@/lib/toast'
import { AddRecords } from './AddRecords'
import { shortDate } from './dates'
import { muscleLists } from './muscles'
import {
  formatPr, useMyPrs, usePrActions,
  type ExerciseGroup, type Pr, type PrInput, type Unit,
} from './pr-api'
import { formatGoal, goalOf, measureOf } from './pr-goal'
import { draftOf, readDraft, RecordFields } from './record-fields'
import { RecordLines } from './RecordLines'
import { searchExercises } from './record-search'
import { WorkoutSections } from './WorkoutsPage'

const num = (s: string) => (s.trim() === '' ? null : Number(s))

/** More exercises than this and the page gets a search field. */
const SEARCH_OVER = 7

/** One record with its date: used to edit. */
function PrForm({ unit, initial, busy, error, onSubmit }: { unit: Unit; initial: Pr; busy: boolean; error?: string; onSubmit: (pr: PrInput) => void }) {
  const [draft, setDraft] = useState(() => draftOf(initial))
  const [date, setDate] = useState(initial.achieved_on)
  const [problem, setProblem] = useState('')
  useUnsaved(date !== initial.achieved_on || JSON.stringify(draft) !== JSON.stringify(draftOf(initial)))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const pr = readDraft(unit, draft, date)
    setProblem(typeof pr === 'string' ? pr : '')
    if (typeof pr !== 'string') onSubmit(pr)
  }
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <RecordFields unit={unit} name="edit" value={draft} onChange={setDraft} />
      {problem && <p role="alert" className="text-base text-[var(--danger)]">{problem}</p>}
      <Field label="Date" type="date" max={todayIst()} value={date} onChange={(e) => setDate(e.target.value)} />
      {error && <p role="alert" className="text-base text-[var(--danger)]">{error}</p>}
      <button type="submit" disabled={busy} className={primaryBtn}>{busy ? <><Spinner />Saving…</> : 'Save changes'}</button>
    </form>
  )
}

/** The goal for one exercise: one number, above the best so far. */
function GoalForm({ g, best, onDone }: { g: ExerciseGroup; best: Pr; onDone: () => void }) {
  const { setGoal } = usePrActions()
  const current = goalOf(g.exercise.unit, g.prs)
  const measure = measureOf(g.exercise.unit, best)
  const now = best[measure] ?? 0
  const start = current && current.measure === measure && !current.reached ? current.goal : null
  const [value, setValue] = useState(start === null ? '' : String(measure === 'distance_m' ? start / 1000 : measure === 'duration_seconds' ? Math.floor(start / 60) : start))
  const [sec, setSec] = useState(start !== null && measure === 'duration_seconds' ? String(start % 60) : '')
  const [problem, setProblem] = useState('')
  const [first] = useState(() => `${value}:${sec}`)
  useUnsaved(`${value}:${sec}` !== first)
  const typed = measure === 'distance_m' ? Math.round((num(value) ?? 0) * 1000) : measure === 'duration_seconds' ? Math.round((num(value) ?? 0) * 60 + (num(sec) ?? 0)) : measure === 'reps' ? Math.round(num(value) ?? 0) : num(value) ?? 0
  const label = { weight_kg: 'Goal (kg)', reps: 'Goal (reps)', distance_m: 'Goal (km)', duration_seconds: 'Minutes' }[measure]
  const save = (goal: number | null) => setGoal.mutate({ best, goal }, { onSuccess: () => { toast({ tone: 'done', title: goal ? 'Goal set' : 'Goal removed', body: goal ? formatGoal(measure, goal) : undefined }); onDone() } })
  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault()
      if (!(typed > now)) return setProblem(`Pick more than your best, ${formatGoal(measure, now)}.`)
      setProblem(''); save(typed)
    }}>
      <p className="text-base text-muted-foreground">Your best is {formatGoal(measure, now)}</p>
      <div className={measure === 'duration_seconds' ? 'grid grid-cols-2 gap-4' : ''}>
        <Field label={label} type="number" inputMode={measure === 'weight_kg' || measure === 'distance_m' ? 'decimal' : 'numeric'} min="0" step={measure === 'weight_kg' || measure === 'distance_m' ? 'any' : '1'} value={value} error={problem} onChange={(e) => { setValue(e.target.value); setProblem('') }} />
        {measure === 'duration_seconds' && <Field label="Seconds" type="number" inputMode="numeric" min="0" max="59" step="1" value={sec} onChange={(e) => { setSec(e.target.value); setProblem('') }} />}
      </div>
      {setGoal.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save. Try again.</p>}
      <button type="submit" disabled={setGoal.isPending} className={primaryBtn}>{setGoal.isPending ? <><Spinner />Saving…</> : 'Save goal'}</button>
      {current && <button type="button" disabled={setGoal.isPending} onClick={() => save(null)} className={btn('secondary', 'lg')}>Remove goal</button>}
    </form>
  )
}

/** One exercise's records: log a new one, or edit an old one. */
function ExerciseDetail({ g, onGoal, onLog, onEdit }: { g: ExerciseGroup; onGoal: () => void; onLog: () => void; onEdit: (p: Pr) => void }) {
  const { exercise, best, prs } = g
  const goal = goalOf(exercise.unit, prs)
  return (
    <div className="flex flex-col gap-4">
      {best && (
        <ul>
          <Row icon={Target} title={goal ? `Goal ${formatGoal(goal.measure, goal.goal)}` : 'Set a goal'} line={!goal ? 'Something to work towards' : goal.reached ? 'Reached. Set the next one' : `${formatGoal(goal.measure, goal.left)} to go`} onClick={onGoal} />
        </ul>
      )}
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
        <Plus size={20} weight="bold" aria-hidden="true" />Add a record
      </button>
    </div>
  )
}

/** One muscle: a card with a row for each exercise. The scroll marker says the muscle and the exercise beside it. */
function MuscleList({ name, list, onOpen }: { name: string; list: ExerciseGroup[]; onOpen: (g: ExerciseGroup) => void }) {
  return (
    <section aria-label={name} className="break-inside-avoid lg:mb-2">
      <h2 className="flex min-h-12 items-center text-lg font-extrabold leading-6">{name}</h2>
      <ul className="kit-tone-ink kit-card divide-y divide-border overflow-hidden rounded-[var(--radius-lg)]">
        {list.map((g) => {
          const [figure, reps] = g.best ? formatPr(g.exercise.unit, g.best).split(' × ') : []
          return (
            <li key={g.exercise.id} data-mark={`${name} · ${g.exercise.name}`}>
              <button type="button" aria-haspopup="dialog" onClick={() => onOpen(g)} className="kit-row flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left text-base focus-visible:-outline-offset-2">
                <span className="min-w-0 flex-1 break-words">{g.exercise.name}</span>
                {figure ? (
                  <span className="shrink-0 tabular-nums"><span className="font-bold">{figure}</span>{reps && <span className="kit-note"> × {reps}</span>}</span>
                ) : <span className="kit-note shrink-0">No record yet</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function PersonalRecordsPage() {
  const query = useMyPrs()
  const actions = usePrActions()
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [logging, setLogging] = useState<ExerciseGroup | null>(null)
  const [editing, setEditing] = useState<{ g: ExerciseGroup; pr: Pr } | null>(null)
  const wide = useWide()
  const [adding, setAdding] = useState(false)
  const [aiming, setAiming] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const closeEdit = () => { setEditing(null); setConfirmDelete(false); actions.edit.reset(); actions.remove.reset() }
  const list = query.data ?? []
  const opened = list.find((g) => g.exercise.id === openId)
  const searchable = list.length > SEARCH_OVER
  const found = searchable ? list.filter((g) => searchExercises([g.exercise], search).length > 0) : list
  return (
    <div>
      <PageHead title="Records" tabs={<WorkoutSections />} actions={wide ? [{ label: 'Add a record', Icon: Plus, onClick: () => setAdding(true) }] : []} />
      {query.isLoadingError ? (
        <div role="alert" className="kit-tone-ink kit-card flex flex-col items-start gap-3 rounded-[var(--radius-lg)] p-4">
          <p className="text-base font-semibold">Couldn’t load. Try again.</p>
          <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'lg')}>Try again</button>
        </div>
      ) : query.isPending ? <Block size="hero" label="Records" icon={Medal} loading />
        : (
          <div className="flex flex-col gap-2">
            <RecordLines list={list} />
            {list.length === 0 && <p className="text-base text-muted-foreground">No records yet</p>}
            {!wide && <button type="button" aria-haspopup="dialog" onClick={() => setAdding(true)} className={btn('primary', 'cta', 'my-2 first:mt-0')}><Plus size={20} weight="bold" aria-hidden="true" />Add a record</button>}
            {list.length > 0 && (
              <div>
                {searchable && <div className={STICKY_PAGE}><SearchField value={search} onChange={setSearch} label="Search exercises" /></div>}
                {found.length === 0 && (
                  <div role="status" className="flex flex-col items-start gap-2">
                    <p className="text-base">No exercise by that name</p>
                    <button type="button" onClick={() => setSearch('')} className={btn('secondary', 'lg')}>Clear search</button>
                  </div>
                )}
                <div className="flex flex-col gap-2 lg:block lg:columns-2 lg:gap-x-4 xl:columns-3">
                  {muscleLists(found).map((m) => <MuscleList key={m.name} {...m} onOpen={(g) => setOpenId(g.exercise.id)} />)}
                </div>
              </div>
            )}
          </div>
        )}

      <Sheet open={!!opened} onClose={() => setOpenId(null)} title={opened?.exercise.name ?? ''}>
        {opened && <ExerciseDetail g={opened} onGoal={() => setAiming(true)} onLog={() => setLogging(opened)} onEdit={(pr) => setEditing({ g: opened, pr })} />}
      </Sheet>
      <Window open={aiming && !!opened?.best} onClose={() => setAiming(false)} title={opened ? `Goal · ${opened.exercise.name}` : ''}>
        {opened?.best && <GoalForm g={opened} best={opened.best} onDone={() => setAiming(false)} />}
      </Window>
      <AddRecords open={adding} onClose={() => setAdding(false)} />
      <AddRecords open={!!logging} onClose={() => setLogging(null)}
        only={logging ? { name: logging.exercise.name, muscle_group: logging.exercise.muscle_group, unit: logging.exercise.unit, exercise_id: logging.exercise.id } : undefined} />
      <Window open={!!editing} onClose={closeEdit} title={editing ? `Edit record · ${editing.g.exercise.name}` : ''}>
        {editing && (
          <div className="flex flex-col gap-4">
            <PrForm unit={editing.g.exercise.unit} initial={editing.pr} busy={actions.edit.isPending} error={actions.edit.isError ? 'Couldn’t save. Try again.' : undefined}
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
            {actions.remove.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t delete. Try again.</p>}
          </div>
        )}
      </Window>
    </div>
  )
}
