import { complaintText } from '@/features/staff/comms/wa-text'
import { useGymProfile } from '@/features/public/api'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useParams } from 'react-router'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { useCloseToList, Window } from '@/components/shared/Window'
import { btn } from '@/components/shared/styles'
import { useUserId } from '../member/api'
import { useComplaint } from '../member/complaints/api'
import { ComplaintHero, ComplaintThread } from '../member/complaints/ui'
import { useDirectory } from './api'
import { ManageComplaint, NextStepButton } from './ManageComplaint'

/** One complaint in a window over the list. */
export default function OwnerComplaintDetailPage() {
  const { id = '' } = useParams()
  return <Window open onClose={useCloseToList()} title="Complaint" size="xl"><Complaint id={id} /></Window>
}

function Complaint({ id }: { id: string }) {
  const userId = useUserId()
  const complaint = useComplaint(id)
  const directory = useDirectory()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'

  if (complaint.isPending) return <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" />
  if (complaint.isError) return <p role="alert" className="flex flex-wrap items-center gap-3 text-base">Couldn't load this complaint. <button type="button" onClick={() => complaint.refetch()} className={btn('secondary', 'md')}>Try again</button></p>
  if (!complaint.data) return <p>This complaint isn't available.</p>

  const c = complaint.data
  const person = directory.data?.get(c.created_by)
  const nameOf = (uid: string) => (uid === userId ? 'You' : (directory.data?.get(uid)?.full_name ?? directory.data?.get(uid)?.email ?? 'Someone'))

  return (
    // The complaint and the conversation on the left; the owner's controls stay in view on the right. On a phone the
    // order is the complaint, the controls, then the conversation.
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start [&>*]:min-w-0">
      <div className="lg:col-start-1">
        <ComplaintHero status={c.status} visibility={c.visibility} title={c.title} description={c.description} createdAt={c.created_at} resolvedAt={c.resolved_at}>
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-base font-bold">{person?.full_name ?? person?.email ?? 'Member'}</p>
            <ContactIcons phone={person?.phone ?? null} name={person?.full_name} text={complaintText(person?.full_name, c.title, c.status, gym)} />
          </div>
          <NextStepButton id={c.id} status={c.status} />
        </ComplaintHero>
      </div>
      <aside className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:sticky lg:top-4">
        <ManageComplaint key={`${c.status}-${c.visibility}`} id={c.id} status={c.status} visibility={c.visibility} />
      </aside>
      <div className="lg:col-start-1">
        <ComplaintThread id={c.id} nameOf={nameOf} />
      </div>
    </div>
  )
}
