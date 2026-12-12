import { ArrowLeft } from '@phosphor-icons/react'
import { Link, useParams } from 'react-router'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { HealthProfile } from '@/features/health/HealthProfile'
import { ProgressView } from '@/features/progress/ProgressView'
import { formatAgo } from '@/lib/format'
import { ContactButtons } from '../staff/comms/ContactButtons'
import { useMyClients } from './trainer-api'

/** One client: who they are, then their progress with an "Add measurements" form. */
export default function ClientDetailPage() {
  const { memberId } = useParams()
  const clients = useMyClients()
  const client = clients.data?.find((c) => c.member_user_id === memberId)
  return (
    <>
      <Link to="/trainer/clients" className="mb-3 inline-flex h-10 items-center gap-2 text-sm text-muted-foreground">
        <ArrowLeft size={18} aria-hidden="true" /> Clients
      </Link>
      {clients.isPending ? (
        <SkeletonCard className="h-32 rounded-[var(--radius-lg)]" />
      ) : !client ? (
        <p role="alert" className="rounded-[var(--radius-lg)] border p-5 font-semibold">This person is not your client</p>
      ) : (
        <>
          <h1 className="text-4xl font-black">{client.full_name ?? client.email ?? 'Client'}</h1>
          <p className="mb-4 mt-1 text-sm text-muted-foreground">
            {client.phone ? `${client.phone} · ` : ''}
            {client.last_visit ? `Last visited ${formatAgo(client.last_visit)}` : 'Has not visited yet'}
          </p>
          <div className="mb-4"><ContactButtons phone={client.phone} sms={false} /></div>
          <ProgressView memberId={client.member_user_id} canAdd self={false} />
          <h2 className="mb-3 mt-8 text-2xl font-black">Health profile</h2>
          <HealthProfile memberId={client.member_user_id} self={false} canEditTests />
        </>
      )}
    </>
  )
}
