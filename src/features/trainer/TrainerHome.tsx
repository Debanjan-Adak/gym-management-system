import { DotText } from '@/components/shared/Figure'
import { Plus, SlidersHorizontal, Clock } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { Avatar } from '@/components/shared/ListCard'
import { tagCls } from '@/components/shared/styles'
import { useMyChats } from '@/features/chat/chat-api'
import { useMyProfile, useOccupancy } from '@/features/member/api'
import { todayIst } from '@/features/owner/ist'
import { shortTime } from '@/lib/short'
import { useNow } from '@/lib/useNow'
import { countdown, dayHeading, istDay, splitSessions } from './sessions'
import { useAppointments, useClientsInside, useMyClients, useTrainerWorkouts } from './trainer-api'
import { useNames } from './trainer-names'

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
    <Link to="/trainer/schedule" aria-busy={loading || undefined} className={`kit-tone-orange kit-card kit-press kit-enter flex min-h-72 min-w-0 flex-col justify-between gap-4 rounded-[var(--radius-lg)] p-4 [container-type:inline-size] lg:col-span-8 ${loading ? 'skeleton tile-loading' : ''}`}>
      <span className="flex items-center gap-2 text-base font-bold"><Clock size={28} weight="fill" aria-hidden="true" />{soon === 'Now' ? 'On now' : soon ? 'Next session in' : 'Next session'}</span>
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

/** One cell of the small strip under the hero. */
function Cell({ to, label, figure, note }: { to: string; label: string; figure: string; note?: string }) {
  return (
    <Link to={to} className="kit-row flex min-w-0 flex-1 flex-col gap-2 rounded-[var(--radius-md)] p-2">
      <span className="text-base font-bold leading-5">{label}</span>
      <span className="flex flex-wrap items-baseline gap-2">
        <span className="dot-num text-4xl"><DotText value={figure} /></span>
        {note && <span className="kit-note text-base">{note}</span>}
      </span>
    </Link>
  )
}

/** The next session is the hero; who is in, chats and drafts sit around it; then today's time rail. */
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
  const [leftOnly, setLeftOnly] = useState(false)

  const day = (appts.data ?? []).filter((a) => (a.status === 'SCHEDULED' || a.status === 'COMPLETED') && istDay(a.starts_at) === todayStr)
  const rail = leftOnly ? day.filter((a) => a.status === 'SCHEDULED' && Date.parse(a.ends_at) > now) : day
  const next = splitSessions(appts.data ?? [], now).upcoming[0]?.rows[0]
  const soon = next ? countdown(next, now) : null
  const clientsIn = clients.data?.length === 0 ? 0 : inside.data ? new Set(inside.data.map((s) => s.member_user_id)).size : null
  const drafts = (workouts.data ?? []).filter((w) => w.status === 'DRAFT').length
  const unreadChats = chats.data?.filter((c) => c.unread_count > 0).length
  const insideRows = inside.data ?? []

  return (
    <>
      <PageHead
        title={first ? `Hi ${first}` : 'Hi'}
        actions={[
          { label: 'Book a session', Icon: Plus, onClick: () => void navigate('/trainer/schedule?add=1') },
          { label: leftOnly ? 'Show all of today' : 'Show only sessions still to come', Icon: SlidersHorizontal, badge: leftOnly, onClick: () => setLeftOnly((v) => !v) },
        ]}
      />
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-12">
        <NextSession next={next} soon={soon} name={names.get(next?.member_user_id ?? '') ?? 'Client'} today={todayStr} loading={appts.isPending || clients.isPending} failed={appts.isError} />
        <div className="kit-tone-ink kit-card kit-enter flex gap-2 rounded-[var(--radius-lg)] p-2 lg:col-span-4 lg:flex-col">
          <Cell to="/trainer/chat" label="Unread" figure={unreadChats == null ? '–' : String(unreadChats)} />
          <Cell to="/trainer/workouts" label="Drafts" figure={workouts.data ? String(drafts) : '–'} />
          <Cell to="/trainer/clients" label="In gym" figure={occupancy.data ? String(occupancy.data.current_occupancy) : '–'} note={clientsIn ? `${clientsIn} yours` : undefined} />
        </div>
        <section aria-label="Today" className="kit-tone-ink kit-card kit-enter mt-2 rounded-[var(--radius-lg)] p-4 lg:col-span-8">
          <h2 className="flex min-h-12 items-center text-lg font-extrabold">Today<span className="kit-note ml-2 tabular-nums">{appts.data ? rail.length : ''}</span></h2>
          {appts.isPending ? <div className="skeleton h-24 rounded-[var(--radius-md)]" />
            : rail.length === 0 ? <p className="kit-note py-4 text-base">{appts.isError ? 'Couldn’t load sessions' : leftOnly && day.length ? 'None left today' : 'No sessions today'}</p>
            : <DayRail rows={rail} names={names} now={now} />}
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
