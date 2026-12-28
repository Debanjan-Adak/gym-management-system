import { WorkoutForm, type WorkoutToEdit } from './WorkoutForm'
import { setsText } from '../member/sets'
import { Barbell, ChatCircle, Check, X, ChatText, Megaphone, Plus, QrCode, Ranking, Receipt, SignOut, UsersThree, PaperPlaneTilt } from '@phosphor-icons/react'
import { useState } from 'react'
import { toast } from '@/lib/toast'
import { Block, PageHead, Row, RowGroup, SplitBar, type Tone } from '@/components/kit'
import { AddButton } from '@/components/shared/AddButton'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { dangerBtn, buttonRow } from '@/components/shared/Field'
import { Avatar } from '@/components/shared/ListCard'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { OpensHere } from '@/components/shared/OpensHere'
import { QueryList } from '@/components/shared/QueryState'
import { Sheet } from '@/components/shared/Sheet'
import { addDays, todayIst } from '@/features/owner/ist'
import { useNow } from '@/lib/useNow'
import { useWide } from '@/lib/useWide'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings } from '@/features/auth/AccountSettings'
import { FeedbackButton } from '@/features/feedback/FeedbackButton'
import { MenuGroup } from '@/features/reception/MenuGroup'
import { useCapped } from '@/features/reception/useCapped'
import { shortAgo, shortDate } from '@/lib/short'
import {
  useAppointments, useClientsInside, useMyClients, useSetAppointmentStatus, useDeleteDraft, useSubmitWorkout, useTrainerWorkouts,
} from './trainer-api'
import { useMyYogaTrainer } from '@/features/yoga/yoga-api'
import { ScheduleSessionForm } from './ScheduleSessionForm'
import { countdown, dayHeading, istDay, splitSessions } from './sessions'
import { SessionCard } from './SessionCard'
import { workoutStatus as statusOf } from './workout-status'
import { useNames } from './trainer-names'
import { Spinner } from '@/components/ui/spinner'
import { btn, tagCls } from '@/components/shared/styles'

export { TrainerHome } from './TrainerHome'

const SUB: Record<string, string> = { ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', EXPIRED: 'Expired' }
const APPT: Record<string, string> = { SCHEDULED: 'Scheduled', COMPLETED: 'Done', CANCELLED: 'Cancelled', NO_SHOW: 'No show' }
// Session cards take these one after another, so neighbours never match.
const CARD_TONES: Tone[] = ['orange', 'lilac', 'pink', 'yellow', 'blue', 'brown']

type Client = NonNullable<ReturnType<typeof useMyClients>['data']>[number]

function ClientGroup({ title, rows, insideIds }: { title: string; rows: Client[]; insideIds: Set<string> }) {
  const { shown, more } = useCapped(rows)
  return (
    <RowGroup title={title} mark={title} count={rows.length}>
      {shown.map((c) => (
        <Row
          key={c.link_id}
          to={`/trainer/clients/${c.member_user_id}`}
          avatar={<Avatar name={c.full_name ?? c.email} path={c.avatar_path} />}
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
                tone="orange" size="wide" icon={UsersThree} className="lg:col-span-2" label="Your clients" figure={String(rows.length)} note={inside.data ? `${insideIds.size} in now` : undefined}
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

const sorted = (w: WorkoutRowData) => [...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order)
const who = (w: WorkoutRowData, names: Map<string, string>) => (w.member_user_id ? names.get(w.member_user_id) ?? 'Client' : 'For no one yet')
const nExercises = (n: number) => `${n} ${n === 1 ? 'exercise' : 'exercises'}`

function WorkoutGroup({ title, rows, names, empty, onOpen }: { title: string; rows: WorkoutRowData[]; names: Map<string, string>; empty: string; onOpen: (id: string) => void }) {
  const { shown, more } = useCapped(rows)
  return (
    <RowGroup title={title} count={rows.length} empty={empty}>
      {shown.map((w) => (
        <Row
          key={w.id}
          mark={shortDate(w.session_date)}
          icon={Barbell}
          title={w.title ?? 'Workout'}
          line={`${who(w, names)} • ${shortDate(w.session_date)}`}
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
  const wide = useWide()
  const remove = useDeleteDraft()
  const [form, setForm] = useState<{ from?: WorkoutToEdit; copy?: boolean } | null>(null)
  const [removing, setRemoving] = useState<WorkoutRowData | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = query.data?.find((w) => w.id === openId)
  const exercises = open ? sorted(open) : []
  const said = open?.workout_confirmations[0]?.member_comment
  return (
    <>
      <PageHead title="Workouts" actions={wide ? [{ label: 'New workout', Icon: Plus, onClick: () => setForm({}) }] : []} />
      {!wide && <AddButton label="New workout" onClick={() => setForm({})} />}
      {form && <WorkoutForm {...form} onClose={() => setForm(null)} />}
      <Sheet open={!!open} onClose={() => setOpenId(null)} title={open?.title ?? 'Workout'}>
        {open && (
          <div className="flex flex-col gap-4">
            <p className="flex flex-wrap items-center gap-2 text-base">
              <span className={tagCls(statusOf(open).tone)}>{statusOf(open).label}</span>
              {who(open, names)} · {shortDate(open.session_date)} · {nExercises(exercises.length)}
            </p>
            <ul className="flex flex-col gap-2 rounded-[var(--radius-lg)] bg-secondary p-4 text-base">
              {exercises.map((e) => (
                <li key={e.id}>{e.exercise_name}{e.sets ? ` · ${setsText(e)}` : ''}{e.weight_kg ? ` · ${e.weight_kg} kg` : ''}</li>
              ))}
            </ul>
            {said && <p className="text-base text-muted-foreground">Client said: {said}</p>}
            {open.status === 'DRAFT' && !open.member_user_id ? (
              <div className={buttonRow}>
                <button type="button" onClick={() => { setRemoving(open); setOpenId(null) }} className={btn('danger', 'lg')}>Delete</button>
                <button type="button" onClick={() => { setForm({ from: open }); setOpenId(null) }} className={btn('primary', 'lg')}>Edit or send</button>
              </div>
            ) : open.status === 'DRAFT' ? (
              <div className={buttonRow}>
                <button type="button" onClick={() => { setForm({ from: open }); setOpenId(null) }} className={btn('secondary', 'lg')}>Edit</button>
                <button type="button" disabled={submit.isPending || exercises.length === 0} onClick={() => submit.mutate(open.id)} className={btn('primary', 'lg')}>
                  {submit.isPending ? <><Spinner />Sending…</> : 'Send'}
                </button>
              </div>
            ) : <button type="button" onClick={() => { setForm({ from: open, copy: true }); setOpenId(null) }} className={btn('primary', 'lg')}>Use again</button>}
          </div>
        )}
      </Sheet>
      <ConfirmSheet open={!!removing} title="Delete this draft?" body={removing?.title ?? ''} confirmLabel="Delete" danger onConfirm={() => { if (removing) remove.mutate(removing.id, { onError: () => toast({ tone: 'bad', title: 'Couldn’t delete the draft', body: 'Try again.' }) }); setRemoving(null) }} onClose={() => setRemoving(null)} />
      <QueryList query={query} emptyTitle="No workouts yet">
        {(rows) => {
          const drafts = rows.filter((w) => w.status === 'DRAFT')
          const sent = rows.filter((w) => w.status !== 'DRAFT')
          const count = (l: string) => sent.filter((w) => statusOf(w).label === l).length
          return (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Block
                tone="orange" size="wide" icon={PaperPlaneTilt} label="Sent" figure={String(sent.length)} className="lg:col-span-2"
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

type Appointment = NonNullable<ReturnType<typeof useAppointments>['data']>[number]

export function TrainerSchedule() {
  const appts = useAppointments()
  const setStatus = useSetAppointmentStatus()
  const names = useNames()
  const wide = useWide()
  const [adding, setAdding] = useState(false)
  const closeAdd = () => setAdding(false)
  const [editing, setEditing] = useState<Appointment | null>(null)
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

  // Neither tells the client anything, so one tap is enough, with a way back.
  const mark = (a: Appointment, status: 'COMPLETED' | 'NO_SHOW') => setStatus.mutate({ id: a.id, status }, {
    onSuccess: () => toast({ tone: 'done', title: `${names.get(a.member_user_id) ?? 'Client'}: ${status === 'COMPLETED' ? 'done' : 'no show'}`, action: { label: 'Undo', run: () => setStatus.mutate({ id: a.id, status: 'SCHEDULED' }) } }),
  })

  const card = (a: Appointment, when?: string) => {
    const name = names.get(a.member_user_id) ?? 'Client'
    const soon = a.id === nextId ? countdown(a, now) : null
    const started = a.status === 'SCHEDULED' && Date.parse(a.starts_at) <= now
    return (
      <li key={a.id} data-mark={dayHeading(istDay(a.starts_at), today)}>
        <SessionCard tone={CARD_TONES[order.indexOf(a.id) % CARD_TONES.length]} name={name} when={when} from={a.starts_at} to={a.ends_at} answer={a.status !== 'SCHEDULED' ? null : started ? (
          <div role="group" aria-label={`How did it go with ${name}?`} className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => mark(a, 'COMPLETED')} className={btn('primary', 'lg', '!bg-[var(--occ-fg)] !text-white')}><Check size={20} weight="bold" aria-hidden="true" />Done</button>
            <button type="button" onClick={() => mark(a, 'NO_SHOW')} className={btn('secondary', 'lg', '!bg-white !text-[var(--occ-fg)]')}><X size={20} weight="bold" aria-hidden="true" />No show</button>
          </div>
        ) : (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setEditing(a)} aria-label={`Change the time of the session with ${name}`} className={btn('secondary', 'lg', '!bg-black/10 !text-[var(--kit-fg)]')}>Change time</button>
            <button type="button" onClick={() => setCancelId(a.id)} aria-label={`Cancel the session with ${name}`} className={btn('secondary', 'lg', '!bg-black/10 !text-[var(--kit-fg)]')}>Cancel</button>
          </div>
        )}>
          {soon && <span className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--occ-fg)] px-3 text-sm font-bold text-white">{soon}</span>}
          {a.status !== 'SCHEDULED' && <span className={tagCls(a.status === 'COMPLETED' ? 'good' : 'warn')}>{APPT[a.status] ?? a.status}</span>}
          {started && (
            <RowMenu label={`Actions for the session with ${name}`}>
              {(close) => (
                <MenuItem danger disabled={setStatus.isPending} onClick={() => { close(); setCancelId(a.id) }}>Cancel session</MenuItem>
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
      <PageHead title="Schedule" actions={wide ? [{ label: 'Schedule a session', Icon: Plus, onClick: () => setAdding(true) }] : []} />
      {!wide && <AddButton label="Schedule a session" onClick={() => setAdding(true)} />}
      {editing && <OpensHere title="Change session" onClose={() => setEditing(null)}><ScheduleSessionForm edit={editing} onClose={() => setEditing(null)} /></OpensHere>}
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
              <details className="lg:-mt-2" open={window.matchMedia('(min-width: 1024px)').matches || undefined}>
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
  const { onlyYoga } = useMyYogaTrainer()
  const hidden = onlyYoga ? ['/trainer/chat', '/trainer/leaderboard'] : []
  return (
    <>
      <PageHead title="More" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MenuGroup title="Messages" links={[
          { to: '/trainer/messages', label: 'Send messages', Icon: ChatText },
          { to: '/trainer/chat', label: 'Chat', Icon: ChatCircle },
          { to: '/trainer/community', label: 'Community', Icon: Megaphone },
          { to: '/trainer/leaderboard', label: 'Leaderboard', Icon: Ranking },
        ].filter((l) => !hidden.includes(l.to))} />
        <MenuGroup title="Members" links={[{ to: '/trainer/invitations?add=1', label: 'Invite a member', Icon: QrCode }]} />
        <MenuGroup title="Billing" links={[{ to: '/trainer/pay', label: 'My pay slip', Icon: Receipt }]} />
      </div>
      <div className="mt-6">
        <AccountSettings across />
        <FeedbackButton className="mt-4" />
        <div className="mt-8 lg:mt-6 lg:flex lg:flex-row-reverse lg:items-center lg:justify-end lg:gap-4">
        <p className="break-words text-base text-muted-foreground">{session?.user.email}</p>
        <button onClick={signOut} className={`${dangerBtn} mt-2 inline-flex items-center justify-center gap-2 lg:mt-0`}>
          <SignOut size={20} aria-hidden="true" />
          Log out
        </button>
        </div>
      </div>
    </>
  )
}
