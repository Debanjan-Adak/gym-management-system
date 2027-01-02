import { Barbell, CalendarBlank, CalendarPlus, ChatCircle, Phone, WhatsappLogo } from '@phosphor-icons/react'
import { useGymProfile } from '@/features/public/api'
import { hello } from '../staff/comms/wa-text'
import { useState } from 'react'
import { useWide } from '@/lib/useWide'
import { useNavigate, useParams } from 'react-router'
import { Block, PageHead, Row, RowGroup } from '@/components/kit'
import { dialable } from '@/components/shared/ContactIcons'
import { Avatar } from '@/components/shared/ListCard'
import { OpensHere } from '@/components/shared/OpensHere'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useOpenChat } from '@/features/chat/chat-api'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { useHealthProfile } from '@/features/health/health-api'
import { HealthNotes, HealthProfile } from '@/features/health/HealthProfile'
import { shortTime } from '@/lib/short'
import { todayIst } from '@/features/owner/ist'
import { ProgressView } from '@/features/progress/ProgressView'
import { waHref } from '@/lib/contact'
import { toast } from '@/lib/toast'
import { GENDER_LABEL } from '../staff/GenderAddressFields'
import { QuickAction } from '../staff/QuickAction'
import { ScheduleSessionForm } from './ScheduleSessionForm'
import { dayHeading, istDay, splitSessions } from './sessions'
import { workoutStatus } from './workout-status'
import { useAppointments, useMyClients, useTrainerWorkouts } from './trainer-api'
import { WorkoutForm } from './WorkoutForm'

const days = (from: string, to: string) => Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000))

type View = 'overview' | 'progress' | 'health'

/** One client. What a trainer does with them stays at the top (chat, call, book, set a workout). Below it one view at a time:
 *  the overview (what to watch for, last visit, plan, next session, last workout), progress, or health. */
export default function ClientDetailPage() {
  const { memberId } = useParams()
  const clients = useMyClients()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const [today] = useState(todayIst)
  const [adding, setAdding] = useState<'session' | 'workout' | null>(null)
  const [view, setView] = useState<View>('overview')
  const wide = useWide()
  const health = useHealthProfile(memberId ?? '')
  const appts = useAppointments()
  const workouts = useTrainerWorkouts()
  const chat = useOpenChat()
  const navigate = useNavigate()
  const client = clients.data?.find((c) => c.member_user_id === memberId)
  if (clients.isPending) return <SkeletonCard className="h-72 rounded-[var(--radius-lg)]" />
  if (!client) return <p role="alert" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4 font-semibold">Not your client</p>
  const seen = client.last_visit ? days(istDay(client.last_visit), today) : null
  const left = client.sub_status === 'ACTIVE' && client.sub_end ? days(today, client.sub_end) + 1 : null
  const num = dialable(client.phone)
  const noPhone = () => toast({ tone: 'info', title: 'No phone number saved' })
  const openChat = () => chat.mutate(client.member_user_id, {
    onSuccess: (id) => navigate(`/trainer/chat/${id}`),
    onError: () => toast({ tone: 'bad', title: 'Couldn’t open the chat', body: 'Try again.' }),
  })
  const close = () => setAdding(null)
  const next = splitSessions((appts.data ?? []).filter((a) => a.member_user_id === memberId), Date.now()).upcoming[0]?.rows[0]
  const last = workouts.data?.find((w) => w.member_user_id === memberId)
  const tabs = <FilterTabs label="Client" value={view} onChange={setView} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'progress', label: 'Progress' }, { id: 'health', label: 'Health' }]} />
  return (
    <>
      <PageHead title={client.full_name ?? client.email ?? 'Client'} face={<Avatar name={client.full_name ?? client.email} path={client.avatar_path} />} note={GENDER_LABEL[client.gender ?? '']} tabs={wide ? tabs : undefined} />
      {adding === 'session' && <OpensHere title="Schedule a session" onClose={close}><ScheduleSessionForm memberId={client.member_user_id} onClose={close} /></OpensHere>}
      {adding === 'workout' && <WorkoutForm memberId={client.member_user_id} onClose={close} />}
      <div role="group" aria-label="Quick actions" className="kit-tone-ink kit-card mb-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,3.25rem),1fr))] rounded-[var(--radius-lg)] p-2 lg:max-w-xl">
        <QuickAction label="Chat" Icon={ChatCircle} colour="var(--accent)" busy={chat.isPending} onClick={openChat} />
        <QuickAction label="Call" Icon={Phone} href={num ? `tel:${num}` : undefined} onClick={noPhone} />
        <QuickAction label="WhatsApp" Icon={WhatsappLogo} colour="#25D366" href={waHref(client.phone, hello(client.full_name, gym)) ?? undefined} onClick={noPhone} />
        <QuickAction label="Book" Icon={CalendarPlus} onClick={() => setAdding('session')} />
        <QuickAction label="Workout" Icon={Barbell} onClick={() => setAdding('workout')} />
      </div>
      {!wide && <div className="mb-4">{tabs}</div>}
      {view === 'overview' && (
        <div className="flex flex-col gap-4">
          {health.data && <HealthNotes row={health.data} />}
          {health.isLoadingError && <p role="alert" className="text-base">Couldn’t load health notes. <button type="button" onClick={() => void health.refetch()} className="min-h-11 underline">Try again</button></p>}
          <div className="grid grid-cols-2 gap-2">
            <Block tone="lilac" label="Last visit" figure={seen === null ? '–' : String(seen)} note={seen === null ? 'No visits' : seen === 1 ? 'day ago' : 'days ago'} />
            <Block
              tone="yellow" label="Plan" figure={left === null ? '–' : String(left)}
              note={left !== null ? (left === 1 ? 'day left' : 'days left') : !client.sub_status ? 'No plan' : client.sub_status === 'ACTIVE' ? 'Active' : client.sub_status === 'EXPIRED' ? 'Expired' : client.sub_status === 'FROZEN' ? 'Frozen' : 'Starts soon'}
            />
          </div>
          <RowGroup title="Training" loading={appts.isPending || workouts.isPending} skeletonRows={2}>
            <Row icon={CalendarBlank} title={next ? `${dayHeading(istDay(next.starts_at), today)}, ${shortTime(next.starts_at)}` : appts.isLoadingError ? 'Couldn’t load sessions' : 'No session booked'} line="Next session" {...(next || appts.isLoadingError ? { to: '/trainer/schedule' } : { onClick: () => setAdding('session') })} />
            <Row icon={Barbell} title={last?.title ?? (workouts.isLoadingError ? 'Couldn’t load workouts' : 'No workout yet')} line="Last workout" status={last && workoutStatus(last)} {...(last || workouts.isLoadingError ? { to: '/trainer/workouts' } : { onClick: () => setAdding('workout') })} />
          </RowGroup>
        </div>
      )}
      {view === 'progress' && <ProgressView memberId={client.member_user_id} canAdd self={false} />}
      {view === 'health' && <HealthProfile memberId={client.member_user_id} self={false} canEditTests brief />}
    </>
  )
}
