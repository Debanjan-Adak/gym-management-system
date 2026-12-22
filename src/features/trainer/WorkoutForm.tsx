import { changed } from '@/lib/changed'
import { Check, Minus, Plus, Trash } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { Row, RowGroup } from '@/components/kit'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Field, TextAreaField } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { addDays, istParts, todayIst } from '@/features/owner/ist'
import { toast } from '@/lib/toast'
import { setsText } from '../member/sets'
import { useExerciseCatalogue, useMyClients, useSaveWorkout, useTrainerWorkouts } from './trainer-api'
import { ClientPicker } from './ClientPicker'
import { missing, startingRow, step, suggestTitle, toRow, type CatalogueItem, type ExerciseRow } from './workout-form'

export type WorkoutToEdit = NonNullable<ReturnType<typeof useTrainerWorkouts>['data']>[number]
type Day = 'today' | 'tomorrow' | 'other'

const summary = (x: ExerciseRow) => [setsText({ sets: Number(x.sets) || null, reps: x.reps || null }), x.weight_kg && `${x.weight_kg} kg`].filter(Boolean).join(', ') || 'Tap to fill in'

/** A number with a big − and + on each side; it can still be typed. */
function Stepper({ label, value, by, min, decimal, onChange }: { label: string; value: string; by: number; min: number; decimal?: boolean; onChange: (v: string) => void }) {
  const less = step(value, -by, min)
  const more = step(value, by, min)
  const round = 'kit-press grid size-12 shrink-0 place-items-center rounded-full bg-foreground/10 disabled:opacity-30'
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-base font-bold">{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`Less: ${label}`} disabled={less === null} onClick={() => less !== null && onChange(less)} className={round}><Minus size={20} weight="bold" aria-hidden="true" /></button>
        <input
          aria-label={label} value={value} placeholder={min === 0 ? '0' : ''} maxLength={decimal ? 6 : 20} inputMode={decimal ? 'decimal' : by === 1 && min === 1 && label === 'Sets' ? 'numeric' : 'text'}
          onFocus={(e) => e.currentTarget.select()} onChange={(e) => onChange(e.target.value)}
          className="h-12 w-20 rounded-[var(--radius-md)] bg-transparent text-center text-xl font-black tabular-nums"
        />
        <button type="button" aria-label={`More: ${label}`} disabled={more === null} onClick={() => more !== null && onChange(more)} className={round}><Plus size={20} weight="bold" aria-hidden="true" /></button>
      </div>
    </div>
  )
}

/** Tap the exercises to put in, grouped by muscle. Search narrows the list; a name that is not in it can be added as typed. */
function Picker({ rows, catalogue, own, onToggle }: { rows: ExerciseRow[]; catalogue: ReturnType<typeof useExerciseCatalogue>; own: string[]; onToggle: (name: string, unit?: string) => void }) {
  const [text, setText] = useState('')
  const q = text.trim().toLowerCase()
  const items: CatalogueItem[] = [...own.map((name) => ({ name, muscle_group: 'Used before', unit: 'WEIGHT_REPS' })), ...(catalogue.data ?? [])]
  const found = items.filter((c) => `${c.name} ${c.muscle_group ?? ''}`.toLowerCase().includes(q))
  const groups = [...new Set(found.map((c) => c.muscle_group ?? 'Other'))]
  const picked = (name: string) => rows.some((r) => r.exercise_name.toLowerCase() === name.toLowerCase())
  const known = items.some((c) => c.name.toLowerCase() === q)
  const chip = 'kit-press inline-flex min-h-12 items-center gap-2 rounded-full px-4 text-left text-base font-bold'
  return (
    <div className="flex flex-col gap-6">
      <Field label="Search or type your own" type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={100} />
      {q.length > 1 && !known && (
        <button type="button" onClick={() => { if (!picked(text)) onToggle(text.trim()); setText('') }} className={`${chip} w-fit bg-foreground/10`}><Plus size={20} weight="bold" className="shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">Add {text.trim()}</span></button>
      )}
      {catalogue.isPending && <p role="status" className="flex items-center gap-2 text-base"><Spinner />Loading exercises…</p>}
      {catalogue.isError && <p role="alert" className="text-base">Couldn’t load the list. Type a name to add it, or <button type="button" onClick={() => void catalogue.refetch()} className="min-h-11 underline">try again</button>.</p>}
      {groups.map((g) => (
        <section key={g} aria-label={g}>
          <h3 className="mb-2 text-base font-extrabold">{g}</h3>
          <div className="flex flex-wrap gap-2">
            {found.filter((c) => (c.muscle_group ?? 'Other') === g).map((c) => {
              const on = picked(c.name)
              return (
                <button key={c.name} type="button" aria-pressed={on} onClick={() => onToggle(c.name, c.unit)} className={`${chip} ${on ? 'bg-accent text-accent-foreground' : 'bg-foreground/10'}`}>
                  {on && <Check size={20} weight="bold" aria-hidden="true" />}{c.name}
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

const STEPS = ['Who', 'Exercises', 'Send'] as const

/** Set up a workout on a phone in three steps: who and which day, tap the exercises, then check the numbers and send. A draft
 *  can be saved as soon as there is an exercise. `from` fills it in from a saved workout: a draft is edited, `copy` starts a
 *  new one from it. `memberId`: opened from this client. */
export function WorkoutForm({ from, copy, memberId: forMember, onClose }: { from?: WorkoutToEdit; copy?: boolean; memberId?: string; onClose: () => void }) {
  const clients = useMyClients()
  const workouts = useTrainerWorkouts()
  const catalogue = useExerciseCatalogue()
  const save = useSaveWorkout()
  const [today] = useState(todayIst)
  const first = from && !copy ? istParts(from.session_date).date : today
  const tomorrow = addDays(today, 1)
  const [memberId, setMemberId] = useState(from?.member_user_id ?? forMember ?? '')
  const [day, setDay] = useState<Day>(first === today ? 'today' : first === tomorrow ? 'tomorrow' : 'other')
  const [other, setOther] = useState(first)
  const [rows, setRows] = useState<ExerciseRow[]>(() => (from ? [...from.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order).map(toRow) : []))
  const [name, setName] = useState<string | null>(from?.title ?? null)
  const [notes, setNotes] = useState(from?.trainer_notes ?? '')
  const [noting, setNoting] = useState(!!from?.trainer_notes)
  const [at, setAt] = useState(from && !copy ? 2 : 0)
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  // Set once the workout exists, so trying again after a failure never makes a second one.
  const savedId = useRef<string | null>(from && !copy ? from.id : null)

  const list = clients.data ?? []
  const client = list.length === 1 && !memberId ? list[0] : list.find((c) => c.member_user_id === memberId)
  const past = workouts.data ?? []
  const title = name ?? suggestTitle(rows, catalogue.data ?? [])
  const need = missing(!!client, rows, title)
  const inList = new Set((catalogue.data ?? []).map((c) => c.name.toLowerCase()))
  const own = [...new Map(past.flatMap((w) => w.workout_exercises).filter((e) => !inList.has(e.exercise_name.toLowerCase())).map((e) => [e.exercise_name.toLowerCase(), e.exercise_name])).values()].slice(0, 7)

  const now = { memberId, date: day === 'today' ? today : day === 'tomorrow' ? tomorrow : other, rows, name, notes }
  const [opened] = useState(now)
  const edit = (at: number, k: keyof ExerciseRow, v: string) => setRows((xs) => xs.map((x, i) => (i === at ? { ...x, [k]: v } : x)))
  const toggle = (exercise: string, unit?: string) => {
    setRows((xs) => {
      const rest = xs.filter((x) => x.exercise_name.toLowerCase() !== exercise.toLowerCase())
      return rest.length < xs.length ? rest : [...xs, startingRow(exercise, unit, client?.member_user_id, past)]
    })
  }
  const send = (submit: boolean) => {
    if (!client || need) return
    const date = day === 'today' ? today : day === 'tomorrow' ? tomorrow : other
    save.mutate(
      { savedId, linkId: client.link_id, memberId: client.member_user_id, title: title.trim(), date, notes: notes.trim(), exercises: rows, submit },
      { onSuccess: () => { toast({ tone: 'info', title: submit ? `Sent to ${client.full_name ?? 'client'}` : 'Draft saved' }); onClose() } },
    )
  }
  const close = () => { if (save.isPending) return; if (changed(opened, now)) setLeaving(true); else onClose() }
  const wide = 'flex-1 max-sm:!w-auto'
  const reach = (i: number) => i === 0 || (!!client && (i === 1 || rows.length > 0))
  // Only what this step still needs.
  const hint = at === 0 ? (client ? null : 'Choose a client') : need

  return (
    <>
      <Sheet
        open onClose={close} title={from && !copy ? 'Edit draft' : 'New workout'}
        footer={
          <div className="flex w-full flex-col gap-2">
            {save.isError ? <p role="alert" className="text-base text-[var(--danger)]">Couldn’t save the workout. Try again.</p>
              : hint && <p aria-live="polite" className="text-center text-base text-muted-foreground">{hint}</p>}
            <div className="flex gap-2">
              {at > 0 && <button type="button" disabled={!!need || save.isPending} onClick={() => send(false)} className={btn('secondary', 'lg', wide)}>Save draft</button>}
              {at < 2
                ? <button type="button" disabled={!reach(at + 1)} onClick={() => setAt(at + 1)} className={btn('primary', 'lg', wide)}>Next{at === 1 && rows.length > 0 ? ` (${rows.length})` : ''}</button>
                : <button type="button" disabled={!!need || save.isPending} onClick={() => send(true)} className={btn('primary', 'lg', wide)}>{save.isPending ? <><Spinner />Saving…</> : 'Send'}</button>}
            </div>
          </div>
        }
      >
        <ol aria-label="Steps" className="mb-6 grid grid-cols-3 gap-2">
          {STEPS.map((label, i) => (
            <li key={label}>
              <button type="button" aria-current={i === at ? 'step' : undefined} disabled={!reach(i)} onClick={() => setAt(i)} className="flex min-h-12 w-full flex-col justify-end gap-2 text-left text-base font-bold disabled:text-muted-foreground">
                <span>{i + 1}. {label}</span>
                <span aria-hidden="true" className={`h-2 w-full rounded-full transition-colors duration-[var(--dur-move)] ${i <= at ? 'bg-accent' : 'bg-foreground/15'}`} />
              </button>
            </li>
          ))}
        </ol>
        {at === 0 ? (
          <div className="flex flex-col gap-6">
            {savedId.current ? <p className="text-xl font-black">{client?.full_name ?? 'Client'}</p>
              : clients.isPending ? <p role="status" className="flex items-center gap-2 text-base"><Spinner />Loading clients…</p>
              : clients.isError ? <p role="alert" className="text-base">Couldn’t load your clients. <button type="button" onClick={() => void clients.refetch()} className="min-h-11 underline">Try again</button></p>
              : <ClientPicker clients={list} value={client?.member_user_id ?? ''} onPick={setMemberId} />}
            <div className="flex flex-col gap-2">
              <FilterTabs label="Day" value={day} onChange={setDay} tabs={[{ id: 'today', label: 'Today' }, { id: 'tomorrow', label: 'Tomorrow' }, { id: 'other', label: 'Other day' }]} />
              {day === 'other' && <Field label="Date" type="date" value={other} onChange={(e) => setOther(e.target.value)} />}
            </div>
          </div>
        ) : at === 1 ? <Picker rows={rows} catalogue={catalogue} own={own} onToggle={toggle} /> : (
          <div className="flex flex-col gap-6">
            <p className="text-xl font-black">{client?.full_name ?? 'Client'}</p>
            <section aria-label="Exercises" className="flex flex-col gap-2">
              {rows.length > 0 && (
                <RowGroup title="Exercises" count={rows.length}>
                  {rows.map((x, i) => (openRow === x.exercise_name ? (
                    <li key={x.exercise_name} className="kit-tone-ink kit-card flex list-none flex-col gap-2 rounded-[var(--radius-lg)] p-4">
                      <button type="button" aria-expanded="true" onClick={() => setOpenRow(null)} className="min-h-11 break-words text-left text-lg font-black">{x.exercise_name}</button>
                      <Stepper label="Sets" value={x.sets} by={1} min={1} onChange={(v) => edit(i, 'sets', v)} />
                      <Stepper label={/[a-z]/i.test(x.reps) ? 'Time' : 'Reps'} value={x.reps} by={1} min={1} onChange={(v) => edit(i, 'reps', v)} />
                      <Stepper label="Weight, kg" value={x.weight_kg} by={2.5} min={0} decimal onChange={(v) => edit(i, 'weight_kg', v)} />
                      <div className="mt-2 flex justify-between gap-2">
                        <button type="button" onClick={() => toggle(x.exercise_name)} className={btn('secondary', 'md')}><Trash size={20} weight="fill" aria-hidden="true" />Remove</button>
                        <button type="button" onClick={() => setOpenRow(null)} className={btn('secondary', 'md')}>Done</button>
                      </div>
                    </li>
                  ) : <Row key={x.exercise_name} title={x.exercise_name} line={summary(x)} onClick={() => setOpenRow(x.exercise_name)} />))}
                </RowGroup>
              )}
            </section>
            {rows.length > 0 && (
              <div className="flex flex-col gap-4">
                <Field label="Workout name" value={title} onChange={(e) => setName(e.target.value)} maxLength={100} />
                {noting
                  ? <TextAreaField label="Note" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
                  : <button type="button" onClick={() => setNoting(true)} className="flex min-h-11 w-fit items-center gap-2 text-base font-bold"><Plus size={20} weight="bold" aria-hidden="true" />Add a note</button>}
              </div>
            )}
          </div>
        )}
      </Sheet>
      <ConfirmSheet open={leaving} title="Leave without saving?" body="Your changes will be lost." confirmLabel="Leave" danger onConfirm={onClose} onClose={() => setLeaving(false)} />
    </>
  )
}
