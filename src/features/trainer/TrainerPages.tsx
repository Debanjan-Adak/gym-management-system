import { ChatText, Barbell, CalendarBlank, CaretDown, ChatCircle, Megaphone, Plus, SignOut, Sparkle } from '@phosphor-icons/react'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { primaryBtn } from '@/components/shared/Field'
import { DotUnits } from '@/components/shared/Figure'
import { StatTile, TONE } from '@/components/shared/StatTile'
import { AddMemberButton } from '@/components/shared/AddMemberButton'
import { Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { OpensHere } from '@/components/shared/OpensHere'
import { QueryList } from '@/components/shared/QueryState'
import { RowLink } from '@/components/shared/RowLink'
import { useAuth } from '@/features/auth/AuthProvider'
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm'
import { callFunction } from '@/lib/supabase/functions'
import { shortAgo, shortDate, shortTime } from '@/lib/short'
import {
  useAppointments, useCreateWorkout, useMyClients, useSetAppointmentStatus, useSubmitWorkout, useTrainerWorkouts,
  type Exercise,
} from './trainer-api'
import { Select } from '@/components/shared/Select'
import { ScheduleSessionForm } from './ScheduleSessionForm'

const field = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground'
const small = 'h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'
const SUB: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', EXPIRED: 'Expired' }
const APPT: Record<string, string> = { SCHEDULED: 'Scheduled', COMPLETED: 'Done', CANCELLED: 'Cancelled', NO_SHOW: 'No show' }
const lenOf = (a: string, b: string) => <span className="dot-num whitespace-nowrap text-lg"><DotUnits text={`${Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60_000)} min`} /></span>

/** The local date-time string a datetime-local input wants, rounded up to the next quarter hour. */
const nextSlot = () => {
  const d = new Date(Date.now() + 15 * 60_000)
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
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
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Home</h1>
        <AddMemberButton to="/trainer/invitations?add=1" />
      </div>
      <div className="tile-grid mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
        <StatTile to="/trainer/clients" label="Clients" value={clients.data ? String(clients.data.length) : '–'} note="Active" className={TONE.paper} />
        <StatTile to="/trainer/schedule" label="Today" value={appts.data ? String(today.length) : '–'} note="Sessions booked" className={TONE.success} />
        <StatTile to="/trainer/workouts" label="Drafts" value={workouts.data ? String(drafts) : '–'} note="Workouts not sent yet" className={`col-span-2 lg:col-span-1 ${drafts > 0 ? TONE.accent : ''}`} />
      </div>
      <ListCard title="Today's sessions" empty={today.length === 0 ? 'Nothing booked today' : undefined}>
        {today.map((a) => (
          <CompactRow key={a.id} avatar={<Avatar name={names.get(a.member_user_id)} />} title={names.get(a.member_user_id) ?? 'Client'} meta={shortTime(a.starts_at)} value={lenOf(a.starts_at, a.ends_at)} />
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
              <CompactRow
                key={c.link_id}
                to={`/trainer/clients/${c.member_user_id}`}
                avatar={<Avatar name={c.full_name ?? c.email} />}
                title={c.full_name ?? c.email ?? 'Client'}
                tag={!c.sub_status ? <RowTag>No plan</RowTag> : c.sub_status === 'ACTIVE' ? undefined : <RowTag tone={c.sub_status === 'EXPIRED' ? 'warn' : 'neutral'}>{SUB[c.sub_status] ?? c.sub_status}</RowTag>}
                meta={`${c.last_visit ? `Seen ${shortAgo(c.last_visit)}` : 'Not seen yet'} · since ${shortDate(c.started_on)}`}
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

type WorkoutRowData = NonNullable<ReturnType<typeof useTrainerWorkouts>['data']>[number]

function WorkoutRow({ w, client, onSend, sending }: { w: WorkoutRowData; client: string; onSend: () => void; sending: boolean }) {
  const [open, setOpen] = useState(false)
  const st = statusOf(w)
  const said = w.workout_confirmations[0]?.member_comment
  const exercises = [...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order)
  return (
    <>
      <CompactRow
        avatar={<Avatar><Barbell size={22} /></Avatar>}
        title={w.title ?? 'Workout'}
        tag={<RowTag tone={st === 'Confirmed' ? 'good' : st === 'Disputed' ? 'warn' : 'neutral'}>{st === 'Waiting for client' ? 'Sent' : st}</RowTag>}
        meta={`${client} · ${shortDate(w.session_date)} · ${exercises.length} ${exercises.length === 1 ? 'exercise' : 'exercises'}`}
        value={
          <span className="flex items-center">
            <button type="button" aria-expanded={open} aria-label={open ? 'Hide exercises' : 'Show exercises'} onClick={() => setOpen((o) => !o)} className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-foreground/10">
              <CaretDown size={18} aria-hidden="true" className={open ? 'rotate-180' : ''} />
            </button>
            {w.status === 'DRAFT' && (
              <RowMenu label={`Actions for ${w.title ?? 'workout'}`}>
                {(close) => <MenuItem disabled={sending || exercises.length === 0} onClick={() => { close(); onSend() }}>{sending ? 'Sending…' : 'Send to client'}</MenuItem>}
              </RowMenu>
            )}
          </span>
        }
      />
      {open && (
        <li className="pb-3 text-sm">
          <ul className="flex flex-col gap-0.5 rounded-lg bg-secondary p-3">
            {exercises.map((e) => (
              <li key={e.id}>{e.exercise_name}{e.sets ? ` · ${e.sets} x ${e.reps ?? '–'}` : ''}{e.weight_kg ? ` · ${e.weight_kg} kg` : ''}</li>
            ))}
          </ul>
          {said && <p className="mt-2 text-muted-foreground">Client said: {said}</p>}
        </li>
      )}
    </>
  )
}

export function TrainerWorkouts() {
  const query = useTrainerWorkouts()
  const submit = useSubmitWorkout()
  const names = useNames()
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Workouts</h1>
        <Link to="new" aria-label="New workout" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Plus size={22} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <QueryList query={query} emptyTitle="No workouts yet" emptyHint="Tap + to write one for a client.">
        {(rows) => (
          <ListCard>
            {rows.map((w) => (
              <WorkoutRow key={w.id} w={w} client={names.get(w.member_user_id) ?? 'Client'} sending={submit.isPending} onSend={() => submit.mutate(w.id)} />
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}

const blank = (): Exercise => ({ exercise_name: '', sets: '', reps: '', weight_kg: '' })

type PlanDay = { name: string; exercises: { name: string; sets: number; reps: string; rest_seconds: number; note: string }[] }
type Plan = { title: string; days: PlanDay[]; cautions: string[] }

/** markr. Intelligence drafts a plan from the client's health profile; the trainer picks a day to fill the form. */
function useDraftPlan() {
  return useMutation({
    mutationFn: async (memberId: string) => {
      const { data } = await callFunction<{ success: boolean; error?: string; data?: Plan }>('markr-ai', {
        asUser: true, body: { task: 'workout_plan', params: { member_id: memberId } },
      })
      if (!data.success || !data.data) throw new Error(data.error ?? 'markr. Intelligence could not answer. Try again.')
      return data.data
    },
  })
}

export function NewWorkout() {
  const clients = useMyClients()
  const create = useCreateWorkout()
  const navigate = useNavigate()
  const [clientId, setClientId] = useState('')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(nextSlot)
  const [notes, setNotes] = useState('')
  const [exercises, setExercises] = useState<Exercise[]>([blank()])
  const draft = useDraftPlan()
  const fillFromDay = (plan: Plan, d: PlanDay) => {
    setTitle(d.name.slice(0, 100))
    setExercises(d.exercises.map((x) => ({ ...blank(), exercise_name: x.name, sets: String(x.sets), reps: x.reps })))
    const cues = d.exercises.filter((x) => x.note).map((x) => `${x.name}: ${x.note}`)
    setNotes([...plan.cautions, ...cues].join(' · ').slice(0, 500))
  }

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
        {client && (
          <div className="flex flex-col gap-2 rounded-[var(--radius-lg)] border bg-card p-3">
            <button type="button" disabled={draft.isPending} onClick={() => draft.mutate(client.member_user_id)} className="inline-flex h-11 w-fit items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10 disabled:opacity-50">
              <Sparkle size={18} weight="fill" className="text-accent" aria-hidden="true" />
              {draft.isPending ? 'Drafting…' : draft.data ? 'Draft again' : 'Draft with markr. Intelligence'}
            </button>
            {draft.isError && <p role="alert" className="text-sm text-[var(--danger)]">{draft.error.message}</p>}
            {draft.data && (
              <div role="group" aria-label={draft.data.title} className="flex flex-wrap gap-2">
                {draft.data.days.map((d) => (
                  <button key={d.name} type="button" onClick={() => fillFromDay(draft.data!, d)} className="min-h-11 rounded-full bg-[var(--surface-2)] px-4 text-sm font-semibold hover:bg-foreground/10">
                    {d.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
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
  const setStatus = useSetAppointmentStatus()
  const names = useNames()
  const [adding, setAdding] = useState(false)

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Schedule</h1>
        {!adding && <AddAction label="Schedule a session" onClick={() => setAdding(true)} />}
      </div>
      {adding && (
        <div className="mb-4 lg:max-w-xl">
          <OpensHere><ScheduleSessionForm onClose={() => setAdding(false)} /></OpensHere>
        </div>
      )}
      <QueryList query={appts} emptyTitle="No sessions booked" emptyHint="Tap Add to book one.">
        {(rows) => (
          <ListCard title="Upcoming and recent">
            {rows.map((a) => (
              <CompactRow
                key={a.id}
                avatar={<Avatar><CalendarBlank size={22} /></Avatar>}
                title={names.get(a.member_user_id) ?? 'Client'}
                tag={a.status === 'SCHEDULED' ? undefined : <RowTag tone={a.status === 'COMPLETED' ? 'good' : a.status === 'CANCELLED' || a.status === 'NO_SHOW' ? 'warn' : 'neutral'}>{APPT[a.status] ?? a.status}</RowTag>}
                meta={`${shortDate(a.starts_at)} · ${shortTime(a.starts_at)}`}
                value={
                  <span className="flex items-center gap-1">
                    {lenOf(a.starts_at, a.ends_at)}
                    {a.status === 'SCHEDULED' && (
                      <RowMenu label={`Actions for the session with ${names.get(a.member_user_id) ?? 'client'}`}>
                        {(close) => (
                          <>
                            <MenuItem disabled={setStatus.isPending} onClick={() => { close(); setStatus.mutate({ id: a.id, status: 'COMPLETED' }) }}>Mark done</MenuItem>
                            <MenuItem disabled={setStatus.isPending} onClick={() => { close(); setStatus.mutate({ id: a.id, status: 'NO_SHOW' }) }}>No show</MenuItem>
                            <MenuItem danger disabled={setStatus.isPending} onClick={() => { close(); if (window.confirm('Cancel this session?')) setStatus.mutate({ id: a.id, status: 'CANCELLED' }) }}>Cancel session</MenuItem>
                          </>
                        )}
                      </RowMenu>
                    )}
                  </span>
                }
              />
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
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/trainer/messages" label="Send messages to clients" Icon={ChatText} /></li>
        <li><RowLink to="/trainer/chat" label="Chat with clients" Icon={ChatCircle} /></li>
        <li><RowLink to="/trainer/community" label="Community" Icon={Megaphone} /></li>
      </ul>
      <ChangePasswordForm />
      <button onClick={signOut} className={`${primaryBtn} mt-6 inline-flex w-full items-center justify-center gap-2`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </>
  )
}

