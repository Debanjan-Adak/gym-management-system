import { SkeletonCard } from '@/components/shared/Skeleton'
import { useParams } from 'react-router'
import { useUserId } from '../api'
import { useComplaint } from './api'
import { MemberActionTaken } from '@/features/owner/ComplaintAction'
import { ComplaintHero, ComplaintThread } from './ui'

export default function ComplaintDetailPage() {
  const { id = '' } = useParams()
  const userId = useUserId()
  const complaint = useComplaint(id)

  if (complaint.isPending) return <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" />
  if (complaint.isLoadingError) return <p role="alert">Couldn't load this complaint</p>
  if (!complaint.data) return <p>This complaint isn't available.</p>

  const c = complaint.data
  const mine = c.created_by === userId
  // Names are not readable under RLS; on your own complaint, anyone else is the gym team.
  const nameOf = (uid: string) => (uid === userId ? 'You' : mine && c.visibility !== 'COMMUNITY' ? 'Gym team' : 'Member or gym team')

  return (
    <div className="flex flex-col gap-4">
      <ComplaintHero status={c.status} visibility={c.visibility} title={c.title} description={c.description} createdAt={c.created_at} resolvedAt={c.resolved_at} />
      <MemberActionTaken id={c.id} mine={mine} />
      <ComplaintThread id={c.id} nameOf={nameOf} />
    </div>
  )
}
