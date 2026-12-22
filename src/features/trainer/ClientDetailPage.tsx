import { Barbell, CalendarPlus, ChatCircle, Phone, WhatsappLogo } from '@phosphor-icons/react'
import { useGymProfile } from '@/features/public/api'
import { hello } from '../staff/comms/wa-text'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Block, PageHead } from '@/components/kit'
import { dialable } from '@/components/shared/ContactIcons'
import { OpensHere } from '@/components/shared/OpensHere'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useOpenChat } from '@/features/chat/chat-api'
import { HealthProfile } from '@/features/health/HealthProfile'
import { todayIst } from '@/features/owner/ist'
import { ProgressView } from '@/features/progress/ProgressView'
import { waHref } from '@/lib/contact'
import { toast } from '@/lib/toast'
import { QuickAction } from '../staff/QuickAction'
import { ScheduleSessionForm } from './ScheduleSessionForm'
import { istDay } from './sessions'
import { useMyClients } from './trainer-api'
import { WorkoutForm } from './WorkoutForm'

const days = (from: string, to: string) => Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000))

/** One client: what a trainer does with them (chat, call, book, set a workout), last visit, training time and plan in small
 *  blocks, then progress (with an "Add measurements" form) and the health profile. */
export default function ClientDetailPage() {
  const { memberId } = useParams()
  const clients = useMyClients()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const [today] = useState(todayIst)
  const [adding, setAdding] = useState<'session' | 'workout' | null>(null)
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
    onError: () => toast({ tone: 'info', title: 'Couldn’t open the chat', body: 'Try again.' }),
  })
  const close = () => setAdding(null)
  return (
    <>
      <PageHead title={client.full_name ?? client.email ?? 'Client'} />
      {adding === 'session' && <OpensHere title="Schedule a session" onClose={close}><ScheduleSessionForm memberId={client.member_user_id} onClose={close} /></OpensHere>}
      {adding === 'workout' && <WorkoutForm memberId={client.member_user_id} onClose={close} />}
      <div role="group" aria-label="Quick actions" className="kit-tone-ink kit-card mb-2 grid grid-cols-5 rounded-[var(--radius-lg)] p-2 lg:max-w-xl">
        <QuickAction label="Chat" Icon={ChatCircle} colour="var(--accent)" busy={chat.isPending} onClick={openChat} />
        <QuickAction label="Call" Icon={Phone} href={num ? `tel:${num}` : undefined} onClick={noPhone} />
        <QuickAction label="WhatsApp" Icon={WhatsappLogo} colour="#25D366" href={waHref(client.phone, hello(client.full_name, gym)) ?? undefined} onClick={noPhone} />
        <QuickAction label="Book" Icon={CalendarPlus} onClick={() => setAdding('session')} />
        <QuickAction label="Workout" Icon={Barbell} onClick={() => setAdding('workout')} />
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2">
        <Block tone="lilac" label="Last visit" figure={seen === null ? '–' : String(seen)} note={seen === null ? 'No visits' : seen === 0 ? 'Today' : seen === 1 ? 'day ago' : 'days ago'} />
        <Block tone="pink" label="Training" figure={String(days(client.started_on, today))} note="days" />
        <Block
          tone="yellow" label="Plan" figure={left === null ? '–' : String(left)}
          note={left !== null ? (left === 1 ? 'day left' : 'days left') : !client.sub_status ? 'No plan' : client.sub_status === 'ACTIVE' ? 'Active' : client.sub_status === 'EXPIRED' ? 'Expired' : client.sub_status === 'FROZEN' ? 'Frozen' : 'Starts soon'}
        />
      </div>
      <ProgressView memberId={client.member_user_id} canAdd self={false} />
      <h2 className="mb-2 mt-8 text-2xl font-extrabold">Health profile</h2>
      <HealthProfile memberId={client.member_user_id} self={false} canEditTests />
    </>
  )
}
