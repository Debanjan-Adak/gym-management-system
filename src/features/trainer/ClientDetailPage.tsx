import { useGymProfile } from '@/features/public/api'
import { hello } from '../staff/comms/wa-text'
import { useState } from 'react'
import { useParams } from 'react-router'
import { Block, PageHead } from '@/components/kit'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { HealthProfile } from '@/features/health/HealthProfile'
import { todayIst } from '@/features/owner/ist'
import { ProgressView } from '@/features/progress/ProgressView'
import { ContactButtons } from '../staff/comms/ContactButtons'
import { istDay } from './sessions'
import { useMyClients } from './trainer-api'

const days = (from: string, to: string) => Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000))

/** One client: last visit, training time and plan in small blocks, contact, then progress (with an "Add
 *  measurements" form) and the health profile. */
export default function ClientDetailPage() {
  const { memberId } = useParams()
  const clients = useMyClients()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const [today] = useState(todayIst)
  const client = clients.data?.find((c) => c.member_user_id === memberId)
  if (clients.isPending) return <SkeletonCard className="h-72 rounded-[var(--radius-lg)]" />
  if (!client) return <p role="alert" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4 font-semibold">Not your client</p>
  const seen = client.last_visit ? days(istDay(client.last_visit), today) : null
  const left = client.sub_status === 'ACTIVE' && client.sub_end ? days(today, client.sub_end) : null
  return (
    <>
      <PageHead title={client.full_name ?? client.email ?? 'Client'} />
      <div className="grid grid-cols-3 gap-2">
        <Block label="Last visit" figure={seen === null ? '–' : String(seen)} note={seen === null ? 'No visits' : seen === 0 ? 'Today' : seen === 1 ? 'day ago' : 'days ago'} />
        <Block label="Training" figure={String(days(client.started_on, today))} note="days" />
        <Block
          label="Plan" figure={left === null ? '–' : String(left)}
          note={left !== null ? 'days left' : !client.sub_status ? 'No plan' : client.sub_status === 'ACTIVE' ? 'Active' : client.sub_status === 'EXPIRED' ? 'Expired' : client.sub_status === 'FROZEN' ? 'Frozen' : 'Starts soon'}
        />
      </div>
      <div className="my-4"><ContactButtons phone={client.phone} text={hello(client.full_name, gym)} sms={false} /></div>
      {client.phone && <p className="mb-4 text-base text-muted-foreground">{client.phone}</p>}
      <ProgressView memberId={client.member_user_id} canAdd self={false} />
      <h2 className="mb-2 mt-8 text-2xl font-extrabold">Health profile</h2>
      <HealthProfile memberId={client.member_user_id} self={false} canEditTests />
    </>
  )
}
