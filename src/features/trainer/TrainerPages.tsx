import { Barbell, ChatCircle, ChatText, Megaphone, Plus, QrCode, Ranking, Receipt, SignOut, Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Block, PageHead, Row, RowGroup, SplitBar, type Tone } from '@/components/kit'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { dangerBtn, buttonRow, Field, SelectField, TextAreaField } from '@/components/shared/Field'
import { Avatar } from '@/components/shared/ListCard'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { OpensHere } from '@/components/shared/OpensHere'
import { QueryList } from '@/components/shared/QueryState'
import { Sheet } from '@/components/shared/Sheet'
import { addDays, todayIst } from '@/features/owner/ist'
import { useNow } from '@/lib/useNow'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings } from '@/features/auth/AccountSettings'
import { MenuGroup } from '@/features/reception/MenuGroup'
import { useCapped } from '@/features/reception/useCapped'
import { shortAgo, shortDate } from '@/lib/short'
import {
  useAppointments, useClientsInside, useCreateWorkout, useMyClients, useSetAppointmentStatus, useSubmitWorkout, useTrainerWorkouts,
  type Exercise,
} from './trainer-api'
import { ScheduleSessionForm } from './ScheduleSessionForm'
import { countdown, dayHeading, istDay, splitSessions } from './sessions'
import { SessionCard } from './SessionCard'
import { useNames } from './trainer-names'
import { Spinner } from '@/components/ui/spinner'
import { btn, tagCls, type Tone as TagTone } from '@/components/shared/styles'

export { TrainerHome } from './TrainerHome'

const small = 'h-11 rounded-full bg-secondary px-4 text-base font-bold hover:bg-foreground/10 disabled:opacity-50'
const SUB: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', EXPIRED: 'Expired' }
const APPT: Record<string, string> = { SCHEDULED: 'Scheduled', COMPLETED: 'Done', CANCELLED: 'Cancelled', NO_SHOW: 'No show' }
// Session cards take these one after another, so neighbours never match.
const CARD_TONES: Tone[] = ['orange', 'lilac', 'pink', 'yellow', 'blue', 'brown']

/** The local date-time string a datetime-local input wants, rounded up to the next quarter hour. */
const nextSlot = () => {
  const d = new Date(Date.now() + 15 * 60_000)
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

type Client = NonNullable<ReturnType<typeof useMyClients>['data']>[number]

function ClientGroup({ title, rows, insideIds }: { title: string; rows: Client[]; insideIds: Set<string> }) {
  const { shown, more } = useCapped(rows)
  return (
    <RowGroup title={title} count={rows.length}>
      {shown.map((c) => (
        <Row
          key={c.link_id}
          to={`/trainer/clients/${c.member_user_id}`}
          avatar={<Avatar name={c.full_name ?? c.email} />}
          title={c.full_name ?? c.email ?? 'Client'}
          line={c.last_visit ? `Seen ${shortAgo(c.last_visit)}` : 'No visits'}
          status={insideIds.has(c.member_user_id) ? { label: 'In gym', tone: 'good' }
            : !c.sub_status ? { label: 'No plan', tone: 'neutral' }
            : c.sub_status === 'ACTIVE' ? undefined
            : { label: SUB[c.sub_status] ?? c.sub_status, tone: c.sub_status === 'EXPIRED' ? 'bad' : c.sub_status === 'FROZEN' ? 'info' : 'neutral' }}
        />
      ))}
      {more}
    </RowGroup>
  )
}

export function TrainerClients() {
  const query = useMyClients()
  const inside = useClientsInside((query.data ?? []).map((c) => c.member_user_id))
  const insideIds = new Set((inside.data ?? []).map((s) => s.member_user_id))
  return (
    <>
      <PageHead title="Clients" />
      <QueryList query={query} emptyTitle="No clients yet">
        {(rows) => {
          const active = rows.filter((c) => c.sub_status === 'ACTIVE')
          const rest = rows.filter((c) => c.sub_status !== 'ACTIVE')
          return (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Block
                tone="orange" size="wide" className="lg:col-span-2" label="Your clients" figure={String(rows.length)} note={inside.data ? `${insideIds.size} in now` : undefined}
                visual={<SplitBar label="Plans" segments={[{ label: 'Active plan', value: active.length }, { label: 'Not active', value: rest.length }]} />}
              />
              {active.length > 0 && <div className={rest.length ? '' : 'lg:col-span-2'}><ClientGroup title="Active plan" rows={active} insideIds={insideIds} /></div>}
              {rest.length > 0 && <div className={active.length ? '' : 'lg:col-span-2'}><ClientGroup title="Inactive plan" rows={rest} insideIds={insideIds} /></div>}
            </div>
          )
        }}
      </QueryList>
    </>
  )
}

type WorkoutRowData = NonNullable<ReturnType<typeof useTrainerWorkouts>['data']>[number]

const statusOf = (w: WorkoutRowData): { label: string; tone: TagTone } => {
  if (w.status === 'DRAFT') return { label: 'Draft', tone: 'neutral' }
  const r = w.workout_confirmations[0]?.response
  return r === 'CONFIRMED' ? { label: 'Confirmed', tone: 'good' } : r === 'DISPUTED' ? { label: 'Disputed', tone: 'warn' } : { label: 'Sent', tone: 'info' }
}
const sorted = (w: WorkoutRowData) => [...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order)
const nExercises = (n: number) => `${n} ${n === 1 ? 'exercise' : 'exercises'}`

function WorkoutGroup({ title, rows, names, empty, onOpen, className }: { title: string; rows: WorkoutRowData[]; names: Map<string, string>; empty: string; onOpen: (id: string) => void; className?: string }) {
  const { shown, more } = useCapped(rows)
  return (
    <RowGroup title={title} count={rows.length} empty={empty} className={className}>
      {shown.map((w) => (
        <Row
          key={w.id}
          icon={Barbell}
          title={w.title ?? 'Workout'}
          line={`${names.get(w.member_user_id) ?? 'Client'} • ${shortDate(w.session_date)}`}
          status={statusOf(w)}
          onClick={() => onOpen(w.id)}
        />
      ))}
      {more}
    </RowGroup>
  )
}

export function TrainerWorkouts() {
  const query = useTrainerWorkouts()
  const submit = useSubmitWorkout()
  const names = useNames()
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = query.data?.find((w) => w.id === openId)
  const exercises = open ? sorted(open) : []
  const said = open?.workout_confirmations[0]?.member_comment
  return (
    <>
      <PageHead title="Workouts" actions={[{ label: 'New workout', Icon: Plus, onClick: () => setAdding(true) }]} />
      {adding && <OpensHere title="New workout" onClose={() => setAdding(false)}><NewWorkout onClose={() => setAdding(false)} /></OpensHere>}
      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open?.title ?? 'Workout'}>
        {open && (
          <div className="flex flex-col gap-4">
            <p className="flex flex-wrap items-center gap-2 text-base">
              <span className={tagCls(statusOf(open).tone)}>{statusOf(open).label}</span>
              {names.get(open.member_user_id) ?? 'Client'} · {shortDate(open.session_date)} · {nExercises(exercises.length)}
            </p>
            <ul className="flex flex-col gap-2 rounded-[var(--radius-lg)] bg-secondary p-4 text-base">
              {exercises.map((e) => (
                <li key={e.id}>{e.exercise_name}{e.sets ? ` · ${e.sets} x ${e.reps ?? '–'}` : ''}{e.weight_kg ? ` · ${e.weight_kg} kg` : ''}</li>
              ))}
            </ul>
            {said && <p className="text-base text-muted-foreground">Client said: {said}</p>}
            {open.status === 'DRAFT' && (
              <button type="button" disabled={submit.isPending || exercises.length === 0} onClick={() => submit.mutate(open.id)} className={btn('primary', 'lg')}>
                {submit.isPending ? <><Spinner />Sending…</> : 'Send to client'}
              </button>
            )}
          </div>
        )}
      </Sheet>
      <QueryList query={query} emptyTitle="No workouts yet">
        {(rows) => {
          const drafts = rows.filter((w) => w.status === 'DRAFT')
          const sent = rows.filter((w) => w.status !== 'DRAFT')
          const count = (l: string) => sent.filter((w) => statusOf(w).label === l).length
          return (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Block
                tone="orange" size="wide" label="Sent" figure={String(sent.length)} className="lg:col-span-2"
                visual={sent.length > 0 && <SplitBar label="Client answers" segments={[{ label: 'Confirmed', value: count('Confirmed') }, { label: 'Waiting', value: count('Sent') }, { label: 'Disputed', value: count('Disputed') }]} />}
              />
              <WorkoutGroup title="Drafts" rows={drafts} names={names} empty="No drafts" onOpen={setOpenId} />
              <WorkoutGroup title="Sent" rows={sent} names={names} empty="None sent" onOpen={setOpenId} />
            </div>
          )
        }}
      </QueryList>
    </>
  )
}

const blank = (): Exercise => ({ exercise_name: '', sets: '', reps: '', weight_kg: '' })

export function NewWorkout({ onClose }: { onClose?: () => void } = {}) {
  const clients = useMyClients()
  const create = useCreateWorkout()
  const [clientId, setClientId] = useState('')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(nextSlot)
  const [notes, setNotes] = useState('')
  const [exercises, setExercises] = useState<Exercise[]>([blank()])

  const client = clients.data?.find((c) => c.link_id === clientId)
  const filled = exercises.filter((e) => e.exercise_name.trim() !== '')
  const valid = !!client && title.trim().length >= 2 && filled.length > 0
  const set = (i: number, k: keyof Exercise, v: string) => setExercises((xs) => xs.map((x, j) => (j === i ? { ...x, [k]: v } : x)))
  const save = (submit: boolean) =>
    client && create.mutate({ linkId: client.link_id, memberId: client.member_user_id, title: title.trim(), date, notes: notes.trim(), exercises: filled, submit }, { onSuccess: () => onClose?.() })

  return (
    <>
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (valid) save(false) }}>
        <SelectField label="Client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
          <option value="">Choose a client</option>
          {(clients.data ?? []).map((c) => (
            <option key={c.link_id} value={c.link_id}>{c.full_name ?? c.email}</option>
          ))}
        </SelectField>
        <Field label="Title" placeholder="For example, Push day" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} />
        <Field label="Date and time" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
        <h2 className="mt-2 text-lg font-extrabold">Exercises</h2>
        {exercises.map((x, i) => (
          <div key={i} className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
            <Field label={`Exercise ${i + 1}`} value={x.exercise_name} onChange={(e) => set(i, 'exercise_name', e.target.value)} maxLength={100} />
            <div className="grid grid-cols-3 gap-2">
              <Field label="Sets" inputMode="numeric" value={x.sets} onChange={(e) => set(i, 'sets', e.target.value)} />
              <Field label="Reps" value={x.reps} onChange={(e) => set(i, 'reps', e.target.value)} maxLength={20} />
              <Field label="Weight (kg)" inputMode="decimal" value={x.weight_kg} onChange={(e) => set(i, 'weight_kg', e.target.value)} />
            </div>
            {exercises.length > 1 && <button type="button" onClick={() => setExercises((xs) => xs.filter((_, j) => j !== i))} className={`${small} flex w-fit items-center gap-2`}><Trash size={20} aria-hidden="true" />Remove</button>}
          </div>
        ))}
        <button type="button" onClick={() => setExercises((xs) => [...xs, blank()])} className={`${small} flex w-fit items-center gap-2`}><Plus size={20} weight="bold" aria-hidden="true" />Add exercise</button>
        <TextAreaField label="Notes (optional)" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
        {create.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn’t save the workout. Try again.</p>}
        <div className={buttonRow}>
          <button type="submit" disabled={!valid || create.isPending} className={btn('secondary', 'lg')}>Save draft</button>
          <button type="button" disabled={!valid || create.isPending} onClick={() => save(true)} className={btn('primary', 'lg')}>
            {create.isPending ? <><Spinner />Saving…</> : 'Send to client'}
          </button>
        </div>
      </form>
    </>
  )
}

type Appointment = NonNullable<ReturnType<typeof useAppointments>['data']>[number]

export function TrainerSchedule() {
  const appts = useAppointments()
  const setStatus = useSetAppointmentStatus()
  const names = useNames()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState(false)
  // Home's + button arrives with ?add=1.
  const adding = open || params.get('add') === '1'
  const closeAdd = () => { setOpen(false); if (params.has('add')) setParams((p) => { p.delete('add'); return p }, { replace: true }) }
  const [cancelId, setCancelId] = useState<string | null>(null)
  const now = useNow()
  const today = todayIst()
  const { upcoming, past } = splitSessions(appts.data ?? [], now)
  // Only today's next session counts down.
  const nextId = upcoming[0]?.day === today ? upcoming[0].rows[0].id : null
  // Ended but never marked: these come first. The rest of the past is history.
  const toMark = past.filter((a) => a.status === 'SCHEDULED')
  const done = past.filter((a) => a.status !== 'SCHEDULED')
  // The next seven days, free ones included, then any day booked further out.
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i))
  // Today always shows; a later day only when it has a session.
  const days = [...week.map((day) => ({ day, rows: upcoming.find((g) => g.day === day)?.rows ?? [] })).filter((g) => g.day === today || g.rows.length > 0), ...upcoming.filter((g) => g.day > week[6])]
  // Colours run on through the groups, so neighbours never match.
  const order = [...toMark, ...upcoming.flatMap((g) => g.rows), ...done].map((a) => a.id)

  const card = (a: Appointment, when?: string) => {
    const name = names.get(a.member_user_id) ?? 'Client'
    const soon = a.id === nextId ? countdown(a, now) : null
    return (
      <li key={a.id}>
        <SessionCard tone={CARD_TONES[order.indexOf(a.id) % CARD_TONES.length]} name={name} when={when} from={a.starts_at} to={a.ends_at}>
          {soon && <span className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--occ-fg)] px-3 text-sm font-bold text-white">{soon}</span>}
          {a.status !== 'SCHEDULED' && <span className={tagCls(a.status === 'COMPLETED' ? 'good' : 'warn')}>{APPT[a.status] ?? a.status}</span>}
          {a.status === 'SCHEDULED' && (
            <RowMenu label={`Actions for the session with ${name}`}>
              {(close) => (
                <>
                  <MenuItem disabled={setStatus.isPending} onClick={() => { close(); setStatus.mutate({ id: a.id, status: 'COMPLETED' }) }}>Mark done</MenuItem>
                  <MenuItem disabled={setStatus.isPending} onClick={() => { close(); setStatus.mutate({ id: a.id, status: 'NO_SHOW' }) }}>No show</MenuItem>
                  <MenuItem danger disabled={setStatus.isPending} onClick={() => { close(); setCancelId(a.id) }}>Cancel session</MenuItem>
                </>
              )}
            </RowMenu>
          )}
        </SessionCard>
      </li>
    )
  }

  return (
    <>
      <ConfirmSheet open={!!cancelId} title="Cancel this session?" confirmLabel="Cancel session" danger pending={setStatus.isPending} onConfirm={() => { if (cancelId) setStatus.mutate({ id: cancelId, status: 'CANCELLED' }); setCancelId(null) }} onClose={() => setCancelId(null)} />
      <PageHead title="Schedule" actions={[{ label: 'Schedule a session', Icon: Plus, onClick: () => setOpen(true) }]} />
      {adding && <OpensHere title="Schedule a session" onClose={closeAdd}><ScheduleSessionForm onClose={closeAdd} /></OpensHere>}
      <QueryList query={appts} emptyTitle="No sessions booked">
        {() => (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start">
            <div className="flex flex-col gap-6 lg:col-span-2">
              {toMark.length > 0 && (
                <section>
                  <h2 className="mb-2 text-lg font-extrabold">{toMark.length} {toMark.length === 1 ? 'session' : 'sessions'} to mark</h2>
                  <ul className="flex flex-col gap-2">{toMark.map((a) => card(a, dayHeading(istDay(a.starts_at), today)))}</ul>
                </section>
              )}
              {days.map((g) => (
                <section key={g.day}>
                  <h2 className="mb-2 text-lg font-extrabold">{dayHeading(g.day, today)}</h2>
                  {g.rows.length ? <ul className="flex flex-col gap-2">{g.rows.map((a) => card(a))}</ul>
                    : <p className="kit-tone-ink kit-card kit-note rounded-[var(--radius-lg)] p-4 text-base">No sessions</p>}
                </section>
              ))}
            </div>
            {/* Open on PC, where there is room beside the coming days. */}
            {done.length > 0 && (
              <details open={window.matchMedia('(min-width: 1024px)').matches || undefined}>
                <summary className="flex min-h-11 cursor-pointer items-center text-lg font-extrabold">Past</summary>
                <ul className="mt-2 flex flex-col gap-2">{done.map((a) => card(a, dayHeading(istDay(a.starts_at), today)))}</ul>
              </details>
            )}
          </div>
        )}
      </QueryList>
    </>
  )
}

export function TrainerMore() {
  const { signOut, session } = useAuth()
  return (
    <>
      <PageHead title="More" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MenuGroup title="Messages" links={[
          { to: '/trainer/messages', label: 'Send messages', Icon: ChatText },
          { to: '/trainer/chat', label: 'Chat', Icon: ChatCircle },
          { to: '/trainer/community', label: 'Community', Icon: Megaphone },
          { to: '/trainer/leaderboard', label: 'Leaderboard', Icon: Ranking },
        ]} />
        <MenuGroup title="Members" links={[{ to: '/trainer/invitations?add=1', label: 'Invite a member', Icon: QrCode }]} />
        <MenuGroup title="Billing" links={[{ to: '/trainer/pay', label: 'My pay slip', Icon: Receipt }]} />
      </div>
      <div className="mt-6 lg:max-w-2xl">
        <AccountSettings />
        <p className="mt-8 break-words text-base text-muted-foreground">{session?.user.email}</p>
        <button onClick={signOut} className={`${dangerBtn} mt-2 inline-flex items-center justify-center gap-2`}>
          <SignOut size={20} aria-hidden="true" />
          Log out
        </button>
      </div>
    </>
  )
}
