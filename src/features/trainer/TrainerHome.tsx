import { DotText } from '@/components/shared/Figure'
import { ArrowUpRight, Barbell, CalendarCheck, ChatCircle, Clock, NotePencil, Plus, Users, UsersThree, WarningCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Block, PageHead, Row, RowGroup } from '@/components/kit'
import { OpensHere } from '@/components/shared/OpensHere'
import { Avatar } from '@/components/shared/ListCard'
import { btn, tagCls } from '@/components/shared/styles'
import { useMyChats } from '@/features/chat/chat-api'
import { useMyProfile, useOccupancy } from '@/features/member/api'
import { todayIst } from '@/features/owner/ist'
import { shortTime } from '@/lib/short'
import { useNow } from '@/lib/useNow'
import { useWide } from '@/lib/useWide'
import { countdown, dayHeading, istDay, splitSessions } from './sessions'
import { useAppointments, useClientsInside, useMyClients, useTrainerWorkouts } from './trainer-api'
import { useNames } from './trainer-names'
import { ScheduleSessionForm } from './ScheduleSessionForm'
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

/** The next session: how long until it, who with and when. */
function NextSession({ next, soon, name, today, loading, failed }: { next: Appointment | undefined; soon: string | null; name: string; today: string; loading: boolean; failed: boolean }) {
  const figure = soon ? soon.replace('in ', '') : next ? shortTime(next.starts_at) : '–'
  const day = next ? dayHeading(istDay(next.starts_at), today) : ''
  return (
    <Link to="/trainer/schedule" aria-busy={loading || undefined} className={`kit-tone-orange kit-card kit-press kit-enter flex min-h-72 min-w-0 flex-col justify-between gap-4 rounded-[var(--radius-lg)] p-4 [container-type:inline-size] lg:col-span-7 ${loading ? 'skeleton tile-loading' : ''}`}>
      <span className="flex items-center gap-2 text-base font-bold">
        <Clock size={28} weight="fill" aria-hidden="true" /><span className="min-w-0 flex-1">{soon === 'Now' ? 'On now' : soon ? 'Next session in' : 'Next session'}</span>
        <ArrowUpRight size={24} weight="bold" aria-hidden="true" className="kit-go shrink-0" />
      </span>
      {!loading && (
        <span className="flex flex-col gap-2">
          <span className="dot-num whitespace-nowrap" style={{ fontSize: 'min(8rem, 19cqi)' }}><DotText value={figure} /></span>
          <span className="break-words text-2xl font-extrabold">{next ? name : failed ? 'Couldn’t load' : 'Nothing booked'}</span>
          {next && <span className="text-base font-bold">{soon ? shortTime(next.starts_at) : day}</span>}
        </span>
      )}
    </Link>
  )
}

/** The next session is the hero; the day in six tiles sits around it; then today's time rail. */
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
  const now = useNow()
  const todayStr = todayIst()
  const [adding, setAdding] = useState<'session' | 'workout' | null>(null)
  const close = () => setAdding(null)
  const wide = useWide()

  const day = (appts.data ?? []).filter((a) => (a.status === 'SCHEDULED' || a.status === 'COMPLETED') && istDay(a.starts_at) === todayStr)
  const { upcoming, past } = splitSessions(appts.data ?? [], now)
  const next = upcoming[0]?.rows[0]
  const left = day.filter((a) => a.status === 'SCHEDULED' && Date.parse(a.ends_at) > now).length
  const toMark = past.filter((a) => a.status === 'SCHEDULED').length
  const soon = next ? countdown(next, now) : null
  const clientsIn = clients.data?.length === 0 ? 0 : inside.data ? new Set(inside.data.map((s) => s.member_user_id)).size : null
  const drafts = (workouts.data ?? []).filter((w) => w.status === 'DRAFT').length
  const count = (n: number | undefined) => (n == null ? '–' : String(n))
  const unreadChats = chats.data?.filter((c) => c.unread_count > 0).length
  const insideRows = inside.data ?? []

  return (
    <>
      <PageHead
        title={first ? `Hi ${first}` : 'Hi'}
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
        <NextSession next={next} soon={soon} name={names.get(next?.member_user_id ?? '') ?? 'Client'} today={todayStr} loading={appts.isPending || clients.isPending} failed={appts.isError} />
        <div className="grid grid-cols-2 gap-2 lg:col-span-5">
          <Block tone="lilac" icon={CalendarCheck} label="Left today" to="/trainer/schedule" loading={appts.isPending} figure={appts.data ? String(left) : '–'} note={appts.data ? `of ${day.length} ${day.length === 1 ? 'session' : 'sessions'}` : undefined} />
          <Block tone="pink" icon={WarningCircle} label="To mark" to="/trainer/schedule" loading={appts.isPending} figure={appts.data ? String(toMark) : '–'} note="Done or no show" />
          <Block tone="yellow" icon={ChatCircle} label="Unread" to="/trainer/chat" loading={chats.isPending} figure={count(unreadChats)} note={unreadChats === 1 ? 'chat' : 'chats'} />
          <Block tone="blue" icon={NotePencil} label="Drafts" to="/trainer/workouts" loading={workouts.isPending} figure={workouts.data ? String(drafts) : '–'} note="Not sent yet" />
          <Block tone="brown" icon={Users} label="Clients" to="/trainer/clients" loading={clients.isPending} figure={count(clients.data?.length)} note={clientsIn == null ? undefined : `${clientsIn} in now`} />
          <Block icon={UsersThree} label="In gym" loading={occupancy.isPending} figure={count(occupancy.data?.current_occupancy)} note="Everyone" />
        </div>
        <section aria-label="Today" className="kit-tone-ink kit-card kit-enter mt-2 rounded-[var(--radius-lg)] p-4 lg:col-span-8">
          <h2 className="flex min-h-12 items-center text-lg font-extrabold">Today<span className="kit-note ml-2 tabular-nums">{appts.data ? day.length : ''}</span></h2>
          {appts.isPending ? <div className="skeleton h-24 rounded-[var(--radius-md)]" />
            : day.length === 0 ? <p className="kit-note py-4 text-base">{appts.isError ? 'Couldn’t load sessions' : 'No sessions today'}</p>
            : <DayRail rows={day} names={names} now={now} />}
        </section>
        <RowGroup
          title="Clients in" count={clientsIn ?? undefined} loading={clients.isPending || (!!clients.data?.length && inside.isPending)} className="mt-2 lg:col-span-4"
          empty={clients.isError || inside.isError ? 'Couldn’t load who is in' : 'No clients in'}
        >
          {insideRows.map((s) => (
            <Row key={s.member_user_id} to={`/trainer/clients/${s.member_user_id}`} avatar={<Avatar name={names.get(s.member_user_id)} />} title={names.get(s.member_user_id) ?? 'Client'} line={`In since ${shortTime(s.check_in)}`} />
          ))}
        </RowGroup>
      </div>
    </>
  )
}
