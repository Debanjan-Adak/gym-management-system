import { Barbell, CalendarCheck, ChatCircle, Plus, Users, UsersThree } from '@phosphor-icons/react'
import { useState } from 'react'
import { Block, PageHead, Row, RowGroup } from '@/components/kit'
import { OpensHere } from '@/components/shared/OpensHere'
import { Avatar } from '@/components/shared/ListCard'
import { btn, tagCls } from '@/components/shared/styles'
import { useMyChats } from '@/features/chat/chat-api'
import { ClassPlan } from '@/features/yoga/ClassPlan'
import { useMyYogaTrainer } from '@/features/yoga/yoga-api'
import { useMyProfile, useOccupancy } from '@/features/member/api'
import { todayIst } from '@/features/owner/ist'
import { shortTime } from '@/lib/short'
import { useNow } from '@/lib/useNow'
import { useWide } from '@/lib/useWide'
import { istDay } from './sessions'
import { useAppointments, useClientsInside, useMyClients } from './trainer-api'
import { useNames } from './trainer-names'
import { ScheduleSessionForm } from './ScheduleSessionForm'
import { TrainerCards } from './TrainerCards'
import { WorkoutForm } from './WorkoutForm'

type Appointment = NonNullable<ReturnType<typeof useAppointments>['data']>[number]

/** Today's sessions as ink rows on a time rail: the start time, a line of round dots, the name. */
function DayRail({ rows, names, now }: { rows: Appointment[]; names: Map<string, string>; now: number }) {
  return (
    <ol className="flex flex-col">
      {rows.map((a, i) => {
        const over = a.status === 'COMPLETED' || Date.parse(a.ends_at) <= now
        return (
          <li key={a.id} className="flex min-h-14 gap-3">
            <span className="w-20 shrink-0 pt-3 text-base font-bold tabular-nums">{shortTime(a.starts_at)}</span>
            <span aria-hidden="true" className="flex shrink-0 flex-col items-center pt-4">
              <span className={`size-3 rounded-full ${over ? 'bg-[var(--border-strong)]' : 'bg-accent'}`} />
              {i < rows.length - 1 && <span className="w-px flex-1 bg-[var(--border-strong)]" />}
            </span>
            <span className="min-w-0 flex-1 break-words pt-3 text-base font-bold">{names.get(a.member_user_id) ?? 'Client'}</span>
            {a.status === 'COMPLETED' && <span className={`${tagCls('good')} mt-3`}>Done</span>}
          </li>
        )
      })}
    </ol>
  )
}

const count = (n: number | undefined) => (n == null ? '–' : String(n))

/** Everyone in the gym, a count only. */
function InGym({ className }: { className?: string }) {
  const occupancy = useOccupancy()
  return <Block icon={UsersThree} label="In gym" loading={occupancy.isPending} figure={count(occupancy.data?.current_occupancy)} note="Everyone" className={className} />
}

export function TrainerHome() {
  const { teachesYoga, onlyYoga, loading } = useMyYogaTrainer()
  const me = useMyProfile().data
  const first = me?.full_name?.trim().split(/\s+/)[0] ?? ''
  const title = first ? `Hi ${first}` : 'Hi'
  // Not known yet which home this is: neither is shown, so the wrong one never flashes.
  if (loading && !onlyYoga) return (
    <>
      <PageHead title={title} />
      {/* The two buttons and the top card of the usual home, so neither drops when it arrives. */}
      <div className="skeleton mb-4 h-12 rounded-full lg:hidden" />
      <div className="skeleton h-72 rounded-[var(--radius-lg)] lg:w-7/12" />
    </>
  )
  if (!onlyYoga) return <GymHome title={title} teachesYoga={teachesYoga} />
  return (
    <>
      <PageHead title={title} />
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8"><ClassPlan /></div>
        <div className="grid min-w-0 content-start lg:col-span-4"><InGym /></div>
      </div>
    </>
  )
}

/** What waits for the trainer, as moving cards; the day in four tiles; then today's time rail. */
function GymHome({ title, teachesYoga }: { title: string; teachesYoga: boolean }) {
  const clients = useMyClients()
  const appts = useAppointments()
  const names = useNames()
  const inside = useClientsInside((clients.data ?? []).map((c) => c.member_user_id))
  const chats = useMyChats()
  const now = useNow()
  const todayStr = todayIst()
  const [adding, setAdding] = useState<'session' | 'workout' | null>(null)
  const close = () => setAdding(null)
  const wide = useWide()

  const day = (appts.data ?? []).filter((a) => (a.status === 'SCHEDULED' || a.status === 'COMPLETED') && istDay(a.starts_at) === todayStr)
  const left = day.filter((a) => a.status === 'SCHEDULED' && Date.parse(a.ends_at) > now).length
  const clientsIn = clients.data?.length === 0 ? 0 : inside.data ? new Set(inside.data.map((s) => s.member_user_id)).size : null
  const unreadChats = chats.data?.filter((c) => c.unread_count > 0).length
  const insideRows = inside.data ?? []

  return (
    <>
      <PageHead
        title={title}
        actions={wide ? [
          { label: 'Book a session', Icon: Plus, onClick: () => setAdding('session') },
          { label: 'New workout', Icon: Barbell, onClick: () => setAdding('workout') },
        ] : []}
      />
      {/* On a phone the bell and the picture hold the title row. */}
      {!wide && (
        <div className="mb-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setAdding('session')} className={btn('primary', 'lg', '!px-2')}><Plus size={20} weight="bold" aria-hidden="true" />Book session</button>
          <button type="button" onClick={() => setAdding('workout')} className={btn('secondary', 'lg', '!px-2')}><Barbell size={20} weight="fill" aria-hidden="true" />New workout</button>
        </div>
      )}
      {adding === 'session' && <OpensHere title="Schedule a session" onClose={close}><ScheduleSessionForm onClose={close} /></OpensHere>}
      {adding === 'workout' && <WorkoutForm onClose={close} />}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7"><TrainerCards onBook={() => setAdding('session')} /></div>
        <div className="grid grid-cols-2 gap-2 lg:col-span-5">
          <Block tone="lilac" icon={CalendarCheck} label="Left today" to="/trainer/schedule" loading={appts.isPending} figure={appts.data ? String(left) : '–'} note={appts.data ? `of ${day.length} ${day.length === 1 ? 'session' : 'sessions'}` : '\u00a0'} />
          <Block tone="yellow" icon={ChatCircle} label="Unread" to="/trainer/chat" loading={chats.isPending} figure={count(unreadChats)} note={unreadChats === 1 ? 'chat' : 'chats'} />
          <Block tone="pink" icon={Users} label="Clients" to="/trainer/clients" loading={clients.isPending} figure={count(clients.data?.length)} note={clientsIn != null ? `${clientsIn} in now` : clients.isPending ? '\u00a0' : undefined} />
          <InGym />
        </div>
        {teachesYoga && <div className="min-w-0 lg:col-span-12"><ClassPlan /></div>}
        <section aria-label="Today" className="kit-tone-ink kit-card mt-2 rounded-[var(--radius-lg)] p-4 lg:col-span-8">
          <h2 className="flex min-h-12 items-center text-lg font-extrabold">Today<span className="kit-note ml-2 tabular-nums">{appts.data ? day.length : ''}</span></h2>
          {appts.isPending ? <div className="skeleton h-24 rounded-[var(--radius-md)]" />
            : day.length === 0 ? <p className="kit-note py-4 text-base">{appts.isLoadingError ? 'Couldn’t load sessions' : 'No sessions today'}</p>
            : <DayRail rows={day} names={names} now={now} />}
        </section>
        <RowGroup
          title="Clients in" count={clientsIn ?? undefined} loading={clients.isPending || (!!clients.data?.length && inside.isPending)} className="mt-2 lg:col-span-4"
          empty={clients.isLoadingError || inside.isLoadingError ? 'Couldn’t load who is in' : 'No clients in'}
        >
          {insideRows.map((s) => (
            <Row key={s.member_user_id} to={`/trainer/clients/${s.member_user_id}`} avatar={<Avatar name={names.get(s.member_user_id)} path={clients.data?.find((c) => c.member_user_id === s.member_user_id)?.avatar_path} />} title={names.get(s.member_user_id) ?? 'Client'} line={`In since ${shortTime(s.check_in)}`} />
          ))}
        </RowGroup>
      </div>
    </>
  )
}
