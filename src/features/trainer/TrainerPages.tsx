import { Barbell, CalendarBlank, Plus, SignOut } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { primaryBtn } from '@/components/shared/Field'
import { Figure } from '@/components/shared/Figure'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { useAuth } from '@/features/auth/AuthProvider'
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm'
import { formatAgo, formatDateTime, formatTime } from '@/lib/format'
import {
  useAddAppointment, useAppointments, useCreateWorkout, useMyClients, useSetAppointmentStatus, useSubmitWorkout, useTrainerWorkouts,
  type Exercise,
} from './trainer-api'
import { Select } from '@/components/shared/Select'

const field = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground'
const EYEBROW = 'flex h-6 items-center text-base font-extrabold leading-none'
const small = 'h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'
const SUB: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', EXPIRED: 'Expired' }
const APPT: Record<string, string> = { SCHEDULED: 'Scheduled', COMPLETED: 'Done', CANCELLED: 'Cancelled', NO_SHOW: 'No show' }

/** The local date-time string a datetime-local input wants, rounded up to the next quarter hour. */
const nextSlot = () => {
  const d = new Date(Date.now() + 15 * 60_000)
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function Tile({ to, label, value, note }: { to?: string; label: string; value: string; note?: string }) {
  const body = (
    <>
      <p className={EYEBROW}>{label}</p>
      <Figure value={value} />
      <div className="mt-2 h-12 text-xs text-[var(--text-faint)] lg:text-sm">{note}</div>
    </>
  )
  const cls = 'tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5'
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>
}

function useNames() {
  const clients = useMyClients()
  return new Map((clients.data ?? []).map((c) => [c.member_user_id, c.full_name ?? c.email ?? 'Client']))
}

export function TrainerHome() {
  const clients = useMyClients()
  const appts = useAppointments()
  const workouts = useTrainerWorkouts()
  const names = useNames()
  const [todayStr] = useState(() => new Date().toDateString())
  const today = (appts.data ?? []).filter((a) => a.status === 'SCHEDULED' && new Date(a.starts_at).toDateString() === todayStr)
  const drafts = (workouts.data ?? []).filter((w) => w.status === 'DRAFT').length
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Home</h1>
      <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <Tile to="/trainer/clients" label="Clients" value={clients.data ? String(clients.data.length) : 'n/a'} note="Active" />
        <Tile to="/trainer/schedule" label="Today" value={appts.data ? String(today.length) : 'n/a'} note="Sessions booked" />
        <Tile to="/trainer/workouts" label="Drafts" value={workouts.data ? String(drafts) : 'n/a'} note="Workouts not sent yet" />
      </div>
      <ListCard title="Today's sessions" empty={today.length === 0 ? 'Nothing booked today' : undefined}>
        {today.map((a) => (
          <ListItem key={a.id} avatar={<Avatar name={names.get(a.member_user_id)} />} who={names.get(a.member_user_id) ?? 'Client'} action="at" target={formatTime(a.starts_at)} date={formatDateTime(a.starts_at)} />
        ))}
      </ListCard>
    </>
  )
}

export function TrainerClients() {
  const query = useMyClients()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Clients</h1>
      <QueryList query={query} emptyTitle="No clients yet" emptyHint="The owner or front desk assigns clients to you.">
        {(rows) => (
          <ListCard>
            {rows.map((c) => (
              <ListItem
                key={c.link_id}
                avatar={<Avatar name={c.full_name ?? c.email} />}
                who={c.full_name ?? c.email ?? 'Client'}
                action={c.last_visit ? `last visited ${formatAgo(c.last_visit)}` : 'has not visited yet'}
                aside={<span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{c.sub_status ? (SUB[c.sub_status] ?? c.sub_status) : 'No plan'}</span>}
                date={`Client since ${c.started_on}`}
              />
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}

const statusOf = (w: NonNullable<ReturnType<typeof useTrainerWorkouts>['data']>[number]) => {
  if (w.status === 'DRAFT') return 'Draft'
  const r = w.workout_confirmations[0]?.response
  return r === 'CONFIRMED' ? 'Confirmed' : r === 'DISPUTED' ? 'Disputed' : 'Waiting for client'
}

export function TrainerWorkouts() {
  const query = useTrainerWorkouts()
  const submit = useSubmitWorkout()
  const names = useNames()
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Workouts</h1>
        <Link to="new" aria-label="New workout" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <QueryList query={query} emptyTitle="No workouts yet" emptyHint="Tap + to write one for a client.">
        {(rows) => (
          <ListCard>
            {rows.map((w) => (
              <ListItem
                key={w.id}
                avatar={<Avatar><Barbell size={22} /></Avatar>}
                who={w.title ?? 'Workout'}
                action="for"
                target={names.get(w.member_user_id) ?? 'client'}
                aside={<span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{statusOf(w)}</span>}
                date={formatDateTime(w.session_date)}
                content={
                  <>
                    <ul className="flex flex-col gap-0.5">
                      {[...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order).map((e) => (
                        <li key={e.id}>{e.exercise_name}{e.sets ? ` · ${e.sets} x ${e.reps ?? '?'}` : ''}{e.weight_kg ? ` · ${e.weight_kg} kg` : ''}</li>
                      ))}
                    </ul>
                    {w.workout_confirmations[0]?.member_comment && <p className="mt-2 text-muted-foreground">Client said: {w.workout_confirmations[0].member_comment}</p>}
                  </>
                }
              >
                {w.status === 'DRAFT' && (
                  <button type="button" disabled={submit.isPending || w.workout_exercises.length === 0} onClick={() => submit.mutate(w.id)} className={`${small} w-fit`}>
                    {submit.isPending ? 'Sending…' : 'Send to client'}
                  </button>
                )}
              </ListItem>
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}

const blank = (): Exercise => ({ exercise_name: '', sets: '', reps: '', weight_kg: '' })

export function NewWorkout() {
  const clients = useMyClients()
  const create = useCreateWorkout()
  const navigate = useNavigate()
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
    client && create.mutate({ linkId: client.link_id, memberId: client.member_user_id, title: title.trim(), date, notes: notes.trim(), exercises: filled, submit }, { onSuccess: () => navigate('/trainer/workouts') })

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">New workout</h1>
      <form className="flex flex-col gap-3 lg:max-w-xl" onSubmit={(e) => { e.preventDefault(); if (valid) save(false) }}>
        <Select aria-label="Client" value={clientId} onChange={(e) => setClientId(e.target.value)} className={field}>
          <option value="">Choose a client</option>
          {(clients.data ?? []).map((c) => (
            <option key={c.link_id} value={c.link_id}>{c.full_name ?? c.email}</option>
          ))}
        </Select>
        <input aria-label="Title" placeholder="Title, for example Push day" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className={field} />
        <input aria-label="Date and time" type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
        <h2 className="mt-2 text-lg font-extrabold">Exercises</h2>
        {exercises.map((x, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-[var(--radius-lg)] border bg-card p-3">
            <input aria-label={`Exercise ${i + 1} name`} placeholder="Exercise" value={x.exercise_name} onChange={(e) => set(i, 'exercise_name', e.target.value)} maxLength={100} className={field} />
            <div className="grid grid-cols-3 gap-2">
              <input aria-label="Sets" placeholder="Sets" inputMode="numeric" value={x.sets} onChange={(e) => set(i, 'sets', e.target.value)} className={field} />
              <input aria-label="Reps" placeholder="Reps" value={x.reps} onChange={(e) => set(i, 'reps', e.target.value)} maxLength={20} className={field} />
              <input aria-label="Weight in kilograms" placeholder="kg" inputMode="decimal" value={x.weight_kg} onChange={(e) => set(i, 'weight_kg', e.target.value)} className={field} />
            </div>
            {exercises.length > 1 && <button type="button" onClick={() => setExercises((xs) => xs.filter((_, j) => j !== i))} className={`${small} w-fit`}>Remove</button>}
          </div>
        ))}
        <button type="button" onClick={() => setExercises((xs) => [...xs, blank()])} className={`${small} w-fit`}>Add exercise</button>
        <textarea aria-label="Notes" placeholder="Notes for the client (optional)" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className="rounded-md border border-[var(--border-strong)] bg-background px-4 py-3 text-base" />
        {create.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t save the workout. Try again.</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={!valid || create.isPending} className="h-12 flex-1 rounded-full border px-5 text-sm font-semibold disabled:opacity-50">Save draft</button>
          <button type="button" disabled={!valid || create.isPending} onClick={() => save(true)} className="h-12 flex-1 rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground disabled:opacity-50">
            {create.isPending ? 'Saving…' : 'Send to client'}
          </button>
        </div>
      </form>
    </>
  )
}

export function TrainerSchedule() {
  const appts = useAppointments()
  const clients = useMyClients()
  const add = useAddAppointment()
  const setStatus = useSetAppointmentStatus()
  const names = useNames()
  const [clientId, setClientId] = useState('')
  const [start, setStart] = useState(nextSlot)
  const [minutes, setMinutes] = useState('60')
  const client = clients.data?.find((c) => c.link_id === clientId)

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Schedule</h1>
      <form
        className="mb-4 flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:max-w-xl lg:p-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (client) add.mutate({ linkId: client.link_id, memberId: client.member_user_id, startsAt: start, minutes: Number(minutes) })
        }}
      >
        <h2 className="text-lg font-extrabold leading-none">Book a session</h2>
        <Select aria-label="Client" value={clientId} onChange={(e) => setClientId(e.target.value)} className={field}>
          <option value="">Choose a client</option>
          {(clients.data ?? []).map((c) => (
            <option key={c.link_id} value={c.link_id}>{c.full_name ?? c.email}</option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-2">
          <input aria-label="Start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className={field} />
          <Select aria-label="Length" value={minutes} onChange={(e) => setMinutes(e.target.value)} className={field}>
            {[30, 45, 60, 90].map((m) => (
              <option key={m} value={m}>{m} minutes</option>
            ))}
          </Select>
        </div>
        {add.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t book it. Try again.</p>}
        <button type="submit" disabled={!client || add.isPending} className={`${primaryBtn} disabled:opacity-50`}>{add.isPending ? 'Booking…' : 'Book session'}</button>
      </form>
      <QueryList query={appts} emptyTitle="No sessions booked">
        {(rows) => (
          <ListCard title="Upcoming and recent">
            {rows.map((a) => (
              <ListItem
                key={a.id}
                avatar={<Avatar><CalendarBlank size={22} /></Avatar>}
                who={names.get(a.member_user_id) ?? 'Client'}
                action="at"
                target={formatTime(a.starts_at)}
                aside={<span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{APPT[a.status] ?? a.status}</span>}
                date={formatDateTime(a.starts_at)}
                ago={formatAgo(a.starts_at)}
              >
                {a.status === 'SCHEDULED' && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: a.id, status: 'COMPLETED' })} className={small}>Done</button>
                    <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: a.id, status: 'NO_SHOW' })} className={small}>No show</button>
                    <button type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: a.id, status: 'CANCELLED' })} className={small}>Cancel</button>
                  </div>
                )}
              </ListItem>
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}

export function TrainerMore() {
  const { signOut, session } = useAuth()
  return (
    <>
      <h1 className="text-4xl font-black">More</h1>
      <p className="mb-4 mt-1 text-sm text-muted-foreground">Signed in as {session?.user.email}</p>
      <ChangePasswordForm />
      <button onClick={signOut} className={`${primaryBtn} mt-6 inline-flex w-full items-center justify-center gap-2`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </>
  )
}

