import { changed } from '@/lib/changed'
import { Check, Minus, Plus, Trash } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { Row, RowGroup } from '@/components/kit'
import { Avatar } from '@/components/shared/ListCard'
import { SearchField, STICKY_SHEET } from '@/components/shared/SearchField'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Field, TextAreaField } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { addDays, istParts, todayIst } from '@/features/owner/ist'
import { toast } from '@/lib/toast'
import { useBackCloses } from '@/lib/useBackCloses'
import { useWide } from '@/lib/useWide'
import { setsText } from '../member/sets'
import { useExerciseCatalogue, useDeleteDraft, useMyClients, useSaveWorkout, useTrainerWorkouts } from './trainer-api'
import { missing, sendTo, startingRow, step, suggestTitle, toRow, type CatalogueItem, type ExerciseRow } from './workout-form'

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
      <div className={`${STICKY_SHEET} -my-2`}><Field label="Search or type your own" type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={100} /></div>
      {q.length > 1 && !known && (
        <button type="button" onClick={() => { if (!picked(text)) onToggle(text.trim()); setText('') }} className={`${chip} w-fit bg-foreground/10`}><Plus size={20} weight="bold" className="shrink-0" aria-hidden="true" /><span className="min-w-0 break-words">Add {text.trim()}</span></button>
      )}
      {catalogue.isPending && <p role="status" className="flex items-center gap-2 text-base"><Spinner />Loading exercises…</p>}
      {catalogue.isLoadingError && <p role="alert" className="text-base">Couldn’t load the list. Type a name to add it, or <button type="button" onClick={() => void catalogue.refetch()} className="min-h-11 underline">try again</button>.</p>}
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

type Client = NonNullable<ReturnType<typeof useMyClients>['data']>[number]
const nameOf = (c: Client) => c.full_name ?? c.email ?? 'Client'
const SHOWN = 6

/** Who gets it: tap one person or several. `fixed` is the client this draft was saved for. */
function People({ clients, to, fixed, onToggle }: { clients: Client[]; to: string[]; fixed?: string; onToggle: (memberId: string) => void }) {
  const [text, setText] = useState('')
  const q = text.trim().toLowerCase()
  const found = clients.filter((c) => `${nameOf(c)} ${c.phone ?? ''}`.toLowerCase().includes(q))
  // The first few, and anyone already picked further down, so nobody is sent a workout from off the screen.
  const shown = found.filter((c, i) => i < SHOWN || to.includes(c.member_user_id))
  const hidden = found.length - shown.length
  return (
    <div className="flex flex-col gap-2">
      {clients.length > SHOWN && <div className={`${STICKY_SHEET} -my-2`}><SearchField value={text} onChange={setText} label="Search clients" /></div>}
      <div role="group" aria-label="Clients" className="flex flex-col gap-2">
        {shown.map((c) => {
          const on = to.includes(c.member_user_id)
          return (
            <button key={c.link_id} type="button" role="checkbox" aria-checked={on} disabled={c.member_user_id === fixed} onClick={() => onToggle(c.member_user_id)}
              className={`kit-press flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-md)] px-3 text-left text-base font-bold ${on ? 'bg-accent text-accent-foreground' : 'bg-secondary'}`}>
              <Avatar name={nameOf(c)} path={c.avatar_path} />
              <span className="min-w-0 flex-1 break-words py-2">{nameOf(c)}</span>
              <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full border-2 border-current ${on ? '' : 'opacity-40'}`}>{on && <Check size={16} weight="bold" />}</span>
            </button>
          )
        })}
      </div>
      {found.length === 0 && <p className="text-base text-muted-foreground">No one matches</p>}
      {hidden > 0 && <p className="text-base text-muted-foreground">{hidden} more. Search to find them.</p>}
    </div>
  )
}

const STEPS = ['Exercises', 'Details', 'Send'] as const

/** Set up a workout in three steps: tap the exercises, check the numbers, then pick who gets it and send. It can be kept as a
 *  draft from the first exercise on, with nobody picked. `from` fills it in from a saved workout: a draft is edited, `copy`
 *  starts a new one from it. `memberId`: opened from this client. */
export function WorkoutForm({ from, copy, memberId: forMember, onClose }: { from?: WorkoutToEdit; copy?: boolean; memberId?: string; onClose: () => void }) {
  const clients = useMyClients()
  const workouts = useTrainerWorkouts()
  const catalogue = useExerciseCatalogue()
  const save = useSaveWorkout()
  const removeDraft = useDeleteDraft()
  const wide = useWide()
  const [today] = useState(todayIst)
  const editing = from && !copy ? from : undefined
  /** The client this draft was saved for. It cannot move to someone else. */
  const fixed = editing?.member_user_id ?? undefined
  const first = editing ? istParts(editing.session_date).date : today
  const tomorrow = addDays(today, 1)
  const [picked, setPicked] = useState<string[]>(() => (fixed ? [fixed] : forMember ? [forMember] : []))
  const [day, setDay] = useState<Day>(first === today ? 'today' : first === tomorrow ? 'tomorrow' : 'other')
  const [other, setOther] = useState(first)
  const [rows, setRows] = useState<ExerciseRow[]>(() => (from ? [...from.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order).map(toRow) : []))
  const [name, setName] = useState<string | null>(from?.title ?? null)
  const [notes, setNotes] = useState(from?.trainer_notes ?? '')
  const [noting, setNoting] = useState(!!notes)
  const [at, setAt] = useState(editing ? 1 : 0)
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  // The workout already saved for each client ('' while it is for nobody), and who has been sent theirs: trying again after a failure never makes a second one.
  const saved = useRef(new Map<string, { current: string | null }>(editing ? [[fixed ?? '', { current: editing.id }]] : []))
  const sent = useRef(new Set<string>())

  const list = clients.data ?? []
  // Only people who are still this trainer's clients.
  const to = sendTo(list.map((c) => c.member_user_id), picked, fixed)
  const past = workouts.data ?? []
  const title = name ?? suggestTitle(rows, catalogue.data ?? [])
  const need = missing(rows, title)
  const inList = new Set((catalogue.data ?? []).map((c) => c.name.toLowerCase()))
  const own = [...new Map(past.flatMap((w) => w.workout_exercises).filter((e) => !inList.has(e.exercise_name.toLowerCase())).map((e) => [e.exercise_name.toLowerCase(), e.exercise_name])).values()].slice(0, 7)

  const date = day === 'today' ? today : day === 'tomorrow' ? tomorrow : other
  const now = { picked, date, rows, name, notes }
  const [opened] = useState(now)
  const edit = (at: number, k: keyof ExerciseRow, v: string) => setRows((xs) => xs.map((x, i) => (i === at ? { ...x, [k]: v } : x)))
  const toggle = (exercise: string, unit?: string) => {
    setRows((xs) => {
      const rest = xs.filter((x) => x.exercise_name.toLowerCase() !== exercise.toLowerCase())
      return rest.length < xs.length ? rest : [...xs, startingRow(exercise, unit, to.length === 1 ? to[0] : undefined, past)]
    })
  }
  const store = (memberId: string, submit: boolean) => {
    const client = list.find((c) => c.member_user_id === memberId)
    if (!saved.current.has(memberId)) saved.current.set(memberId, { current: null })
    return save.mutateAsync({ savedId: saved.current.get(memberId)!, to: client ? { linkId: client.link_id, memberId } : null, title: title.trim(), date, notes: notes.trim(), exercises: rows, submit })
  }
  const done = (words: string, body?: string) => { toast({ tone: 'done', title: words, body }); onClose() }

  const keepDraft = async () => {
    if (need || sending) return
    // Saved for the one client picked, otherwise for nobody yet. An open draft stays as it is.
    const one = editing ? fixed : picked.length === 1 && to.length === 1 ? to[0] : undefined
    setSending(true); setFailed(null)
    try { await store(one ?? '', false); done('Draft saved', to.length && !one ? 'Choose who gets it when you send it.' : undefined) }
    catch { setFailed('Couldn’t save the draft. Try again.'); setSending(false) }
  }
  const send = async () => {
    if (need || !to.length || sending) return
    setSending(true); setFailed(null)
    for (const id of to) {
      if (sent.current.has(id)) continue
      try { await store(id, true); sent.current.add(id) } catch { /* counted below, so the others still go out */ }
    }
    const got = to.filter((id) => sent.current.has(id)).length
    if (got < to.length) { setFailed(got ? `Sent to ${got} of ${to.length}. Try again for the rest.` : 'Couldn’t send the workout. Try again.'); setSending(false); return }
    // Everyone has their own copy now, so the draft that was for nobody goes.
    if (editing && !fixed) removeDraft.mutate(editing.id)
    done(`Sent to ${to.length === 1 ? nameOf(list.find((c) => c.member_user_id === to[0])!) : `${to.length} clients`}`)
  }

  const close = () => { if (sending) return; if (changed(opened, now)) setLeaving(true); else onClose() }
  const back = at > 0 ? () => setAt(at - 1) : undefined
  // The phone's back button does what the arrow does.
  useBackCloses(!wide, () => {
    if (sending || leaving) { setLeaving(false); return true }
    if (back) { back(); return true }
    if (changed(opened, now)) { setLeaving(true); return true }
    onClose()
    return false
  })
  const grow = 'flex-1 max-sm:!w-auto'
  const reach = (i: number) => i === 0 || (i === 1 ? rows.length > 0 : !need)
  // Only what this step still needs.
  const hint = at === 0 ? (rows.length ? null : 'Add an exercise') : need ?? (at === 2 && !to.length && list.length > 0 && !fixed ? 'Choose who gets it' : null)
  const only = to.length === 1 ? list.find((c) => c.member_user_id === to[0]) : undefined

  return (
    <>
      <Sheet
        open size="page" onClose={close} onBack={back} title={editing ? 'Edit draft' : 'New workout'}
        footer={
          <div className="flex w-full flex-col gap-2">
            {failed ? <p role="alert" className="text-base text-[var(--danger)]">{failed}</p>
              : hint && <p aria-live="polite" className="text-center text-base text-muted-foreground">{hint}</p>}
            <div className="flex gap-2">
              {rows.length > 0 && <button type="button" disabled={!!need || sending || sent.current.size > 0} onClick={() => void keepDraft()} className={btn('secondary', 'lg', grow)}>Save draft</button>}
              {at < 2
                ? <button type="button" disabled={!reach(at + 1)} onClick={() => setAt(at + 1)} className={btn('primary', 'lg', grow)}>Next{at === 0 && rows.length > 0 ? ` (${rows.length})` : ''}</button>
                : <button type="button" disabled={!!need || !to.length || sending} onClick={() => void send()} className={btn('primary', 'lg', grow)}>{sending ? <><Spinner />Saving…</> : to.length > 1 ? `Send to ${to.length}` : 'Send'}</button>}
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
        {at === 2 ? (
          <div className="flex flex-col gap-6">
            <section aria-label="Send to" className="flex flex-col gap-2">
              <h3 className="text-base font-extrabold">Send to</h3>
              {clients.isPending ? <p role="status" className="flex items-center gap-2 text-base"><Spinner />Loading clients…</p>
                : clients.isLoadingError ? <p role="alert" className="text-base">Couldn’t load your clients. <button type="button" onClick={() => void clients.refetch()} className="min-h-11 underline">Try again</button></p>
                : fixed && !to.length ? <p className="text-base">This draft was for someone who is no longer your client, so it cannot be sent. Start a new workout for someone else.</p>
                : list.length === 0 ? <p className="text-base">You have no clients yet. Save it as a draft for now.</p>
                : list.length === 1 && only ? <p className="text-xl font-black">{nameOf(only)}</p>
                : <People clients={list} to={to} fixed={fixed} onToggle={(id) => setPicked(to.includes(id) ? to.filter((x) => x !== id) : [...to, id])} />}
            </section>
            <section aria-label="Day" className="flex flex-col gap-2">
              <h3 className="text-base font-extrabold">Day</h3>
              <FilterTabs label="Day" value={day} onChange={setDay} tabs={[{ id: 'today', label: 'Today' }, { id: 'tomorrow', label: 'Tomorrow' }, { id: 'other', label: 'Other day' }]} />
              {day === 'other' && <Field label="Date" type="date" value={other} onChange={(e) => setOther(e.target.value)} />}
            </section>
          </div>
        ) : at === 0 ? <Picker rows={rows} catalogue={catalogue} own={own} onToggle={toggle} /> : (
          <div className="flex flex-col gap-6">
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
