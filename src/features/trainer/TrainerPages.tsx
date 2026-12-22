import { Ranking, ChatText, Barbell, CaretDown, ChatCircle, Megaphone, QrCode, Receipt, SignOut } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { dangerBtn, buttonRow, Field, SelectField, TextAreaField } from '@/components/shared/Field'
import { DotUnits } from '@/components/shared/Figure'
import { StatTile, TILE, TILE_LABEL, TILE_LOADING, TONE } from '@/components/shared/StatTile'
import { AddMemberButton } from '@/components/shared/AddMemberButton'
import { Avatar, CompactRow, ListCard, ListRow, RowTag } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { OpensHere } from '@/components/shared/OpensHere'
import { QueryList } from '@/components/shared/QueryState'
import { RowLink } from '@/components/shared/RowLink'
import { useMyChats } from '@/features/chat/chat-api'
import { todayIst } from '@/features/owner/ist'
import { useNow } from '@/lib/useNow'
import { useAuth } from '@/features/auth/AuthProvider'
import { useMyProfile, useOccupancy } from '@/features/member/api'
import { AccountSettings } from '@/features/auth/AccountSettings'
import { shortAgo, shortDate, shortTime } from '@/lib/short'
import {
  useAppointments, useClientsInside, useCreateWorkout, useMyClients, useSetAppointmentStatus, useSubmitWorkout, useTrainerWorkouts,
  type Exercise,
} from './trainer-api'
import { ScheduleSessionForm } from './ScheduleSessionForm'
import { countdown, dayHeading, istDay, splitSessions } from './sessions'
import { TimeRail } from './TimeRail'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

const small = 'h-11 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'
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
  const me = useMyProfile().data
  const first = me?.full_name?.trim().split(/\s+/)[0] ?? ''
  const occupancy = useOccupancy()
  const inside = useClientsInside((clients.data ?? []).map((c) => c.member_user_id))
  const chats = useMyChats()
  const navigate = useNavigate()
  const now = useNow()
  const todayStr = todayIst()
  const today = (appts.data ?? []).filter((a) => a.status === 'SCHEDULED' && istDay(a.starts_at) === todayStr)
  const next = splitSessions(appts.data ?? [], now).upcoming[0]?.rows[0]
  const clientsIn = clients.data?.length === 0 ? 0 : inside.data ? new Set(inside.data.map((s) => s.member_user_id)).size : null
  const drafts = (workouts.data ?? []).filter((w) => w.status === 'DRAFT').length
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">{first ? `Hi ${first}` : 'Hi'}</h1>
        <AddMemberButton label="Book a session" onClick={() => void navigate('/trainer/schedule?add=1')} />
      </div>
      {/* Bento: the next session is the wide tile, the counts sit around it. */}
      <div className="tile-grid mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        {appts.isPending || clients.isPending ? (
          <div role="status" aria-busy="true" aria-label="Loading next session" className={`${TILE} ${TILE_LOADING} col-span-2 lg:row-span-2`} />
        ) : (
          <Link to="/trainer/schedule" className={`${TILE} ${TONE.refLilac} col-span-2 justify-between gap-4 lg:row-span-2`}>
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className={TILE_LABEL}>Next session</span>
              {next && <RowTag tone="info">{countdown(next, now) ?? dayHeading(istDay(next.starts_at), todayStr)}</RowTag>}
            </span>
            <span className="break-words text-2xl font-black leading-tight">{next ? names.get(next.member_user_id) ?? 'Client' : appts.isError ? "Couldn't load sessions" : 'Nothing booked'}</span>
            {next && <TimeRail from={next.starts_at} to={next.ends_at} />}
            <span className="text-base font-semibold">{today.length} booked today</span>
          </Link>
        )}
        <StatTile to="/trainer/clients" label="Clients in" value={clientsIn === null ? '–' : String(clientsIn)} loading={clients.isPending || (!!clients.data?.length && inside.isPending)} note={occupancy.data ? `${occupancy.data.current_occupancy} people in the gym` : undefined} className={TONE.refBlue} />
        <StatTile to="/trainer/chat" label="Unread chats" value={chats.data ? String(chats.data.filter((c) => c.unread_count > 0).length) : '–'} loading={chats.isPending} note="Waiting for you" className={TONE.refYellow} />
        <StatTile to="/trainer/clients" label="Clients" value={clients.data ? String(clients.data.length) : '–'} loading={clients.isPending} note="Active" className={TONE.refOrange} />
        <StatTile to="/trainer/workouts" label="Drafts" value={workouts.data ? String(drafts) : '–'} loading={workouts.isPending} note="Workouts not sent yet" className={TONE.refPink} />
      </div>
      <div className="mb-4">
        <ListCard title="Clients in now" empty={clients.data?.length === 0 || inside.data?.length === 0 ? 'None of your clients are in' : clients.isError || inside.isError ? "Couldn't load who is in" : undefined}>
          {(inside.data ?? []).map((s) => (
            <CompactRow key={s.member_user_id} to={`/trainer/clients/${s.member_user_id}`} avatar={<Avatar name={names.get(s.member_user_id)} />} title={names.get(s.member_user_id) ?? 'Client'} meta={`In since ${shortTime(s.check_in)}`} />
          ))}
        </ListCard>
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
                phone={c.phone ?? null}
                tag={!c.sub_status ? <RowTag>No plan</RowTag> : c.sub_status === 'ACTIVE' ? undefined : <RowTag tone={c.sub_status === 'EXPIRED' ? 'bad' : c.sub_status === 'FROZEN' ? 'info' : 'neutral'}>{SUB[c.sub_status] ?? c.sub_status}</RowTag>}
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
            <button type="button" aria-expanded={open} aria-label={open ? 'Hide exercises' : 'Show exercises'} onClick={() => setOpen((o) => !o)} className={btn('quiet', 'icon')}>
              <CaretDown size={18} aria-hidden="true" className={open ? 'rotate-180' : ''} />
            </button>
            {w.status === 'DRAFT' && (
              <RowMenu label={`Actions for ${w.title ?? 'workout'}`}>
                {(close) => <MenuItem disabled={sending || exercises.length === 0} onClick={() => { close(); onSend() }}>{sending ? <><Spinner />Sending…</> : 'Send to client'}</MenuItem>}
              </RowMenu>
            )}
          </span>
        }
      />
      {open && (
        <li className="pb-3 text-sm">
          <ul className="flex flex-col gap-1 rounded-lg bg-secondary p-3">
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
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Workouts</h1>
        <AddAction label="New workout" onClick={() => setAdding(true)} />
      </div>
      {adding && <OpensHere title="New workout" onClose={() => setAdding(false)}><NewWorkout onClose={() => setAdding(false)} /></OpensHere>}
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
          <div key={i} className="flex flex-col gap-2 rounded-[var(--radius-lg)] border bg-card p-3">
            <Field label={`Exercise ${i + 1}`} value={x.exercise_name} onChange={(e) => set(i, 'exercise_name', e.target.value)} maxLength={100} />
            <div className="grid grid-cols-3 gap-2">
              <Field label="Sets" inputMode="numeric" value={x.sets} onChange={(e) => set(i, 'sets', e.target.value)} />
              <Field label="Reps" value={x.reps} onChange={(e) => set(i, 'reps', e.target.value)} maxLength={20} />
              <Field label="Weight (kg)" inputMode="decimal" value={x.weight_kg} onChange={(e) => set(i, 'weight_kg', e.target.value)} />
            </div>
            {exercises.length > 1 && <button type="button" onClick={() => setExercises((xs) => xs.filter((_, j) => j !== i))} className={`${small} w-fit`}>Remove</button>}
          </div>
        ))}
        <button type="button" onClick={() => setExercises((xs) => [...xs, blank()])} className={`${small} w-fit`}>Add exercise</button>
        <TextAreaField label="Notes for the client (optional)" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
        {create.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t save the workout. Try again.</p>}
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
  const today = istDay(now)
  const { upcoming, past } = splitSessions(appts.data ?? [], now)
  // Only today's next session counts down.
  const nextId = upcoming[0]?.day === today ? upcoming[0].rows[0].id : null
  const toMark = past.filter((a) => a.status === 'SCHEDULED').length

  const card = (a: Appointment, when?: string) => {
    const name = names.get(a.member_user_id) ?? 'Client'
    const soon = a.id === nextId ? countdown(a, now) : null
    return (
      <ListRow key={a.id}>
        <div className="flex min-h-12 items-center gap-3">
          <Avatar name={name} />
          <div className="min-w-0 flex-1">
            <p className="break-words font-bold leading-snug">{name}</p>
            {when && <p className="mt-1 text-base text-[var(--text-muted)]">{when}</p>}
          </div>
          {soon && <RowTag tone="info">{soon}</RowTag>}
          {a.status !== 'SCHEDULED' && <RowTag tone={a.status === 'COMPLETED' ? 'good' : 'warn'}>{APPT[a.status] ?? a.status}</RowTag>}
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
        </div>
        <div className="mt-2"><TimeRail from={a.starts_at} to={a.ends_at} /></div>
      </ListRow>
    )
  }

  return (
    <>
      <ConfirmSheet open={!!cancelId} title="Cancel this session?" confirmLabel="Cancel session" danger pending={setStatus.isPending} onConfirm={() => { if (cancelId) setStatus.mutate({ id: cancelId, status: 'CANCELLED' }); setCancelId(null) }} onClose={() => setCancelId(null)} />
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Schedule</h1>
        <AddAction label="Schedule a session" onClick={() => setOpen(true)} />
      </div>
      {adding && <OpensHere title="Schedule a session" onClose={closeAdd}><ScheduleSessionForm onClose={closeAdd} /></OpensHere>}
      <QueryList query={appts} emptyTitle="No sessions booked" emptyHint="Tap Add to book one.">
        {() => (
          <div className="flex flex-col gap-6 lg:max-w-2xl">
            {upcoming.length === 0 && <p className="text-base text-muted-foreground">No upcoming sessions.</p>}
            {upcoming.map((g) => (
              <section key={g.day}>
                <h2 className="mb-2 text-lg font-extrabold">{dayHeading(g.day, today)}</h2>
                <ul className="flex flex-col gap-2">{g.rows.map((a) => card(a))}</ul>
              </section>
            ))}
            {past.length > 0 && (
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center text-base font-semibold">
                  Past and cancelled ({past.length}{toMark ? `, ${toMark} to mark` : ''})
                </summary>
                <ul className="mt-2 flex flex-col gap-2">{past.map((a) => card(a, dayHeading(istDay(a.starts_at), today)))}</ul>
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
    // PC: a readable column, not rows and fields stretched across the whole screen.
    <div className="lg:max-w-2xl">
      {/* Own box, so the room kept for the bell applies to the title only, not the whole column. */}
      <div>
        <h1 className="text-4xl font-black">More</h1>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">Signed in as {session?.user.email}</p>
      </div>
      <h2 className="mb-2 text-lg font-extrabold">Messages</h2>
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/trainer/messages" label="Send messages to clients" Icon={ChatText} /></li>
        {/* Phones only: the PC side rail already has these. */}
        <li className="lg:hidden"><RowLink to="/trainer/chat" label="Chat with clients" Icon={ChatCircle} /></li>
        <li className="lg:hidden"><RowLink to="/trainer/community" label="Community" Icon={Megaphone} /></li>
        <li><RowLink to="/trainer/leaderboard" label="Leaderboard" Icon={Ranking} /></li>
      </ul>
      <h2 className="mb-2 text-lg font-extrabold">Members</h2>
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/trainer/invitations?add=1" label="Invite a member" Icon={QrCode} /></li>
      </ul>
      <h2 className="mb-2 text-lg font-extrabold">Billing</h2>
      <ul className="mb-6 flex flex-col gap-[var(--tile-gap)]">
        <li><RowLink to="/trainer/pay" label="My pay slip" Icon={Receipt} /></li>
      </ul>
      <AccountSettings />
      <button onClick={signOut} className={`${dangerBtn} mt-8 inline-flex items-center justify-center gap-2 lg:w-full`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </div>
  )
}

