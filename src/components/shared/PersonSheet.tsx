import { Link } from 'react-router'
import { Avatar, RowTag } from '@/components/shared/ListCard'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { Sheet } from '@/components/shared/Sheet'
import { Block, SkeletonCard } from '@/components/shared/Skeleton'
import { btn } from '@/components/shared/styles'
import { todayIst } from '@/features/owner/ist'
import { classLabel, useLastVisit, useMemberDirectory } from '@/features/staff/members-api'
import { shortAgo, shortDate } from '@/lib/short'

/** "12 days left", "Ends today", "Ended 3 days ago" for a plan end date. */
function daysLeftLabel(end: string) {
  const n = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${todayIst()}T00:00:00Z`)) / 86_400_000)
  const d = (k: number) => `${k} ${k === 1 ? 'day' : 'days'}`
  return n > 0 ? `${d(n)} left` : n === 0 ? 'Ends today' : `Ended ${d(-n)} ago`
}

/** Who someone is, opened over the page they were tapped on: contact icons first, so they can be reached straight away.
 *  `base` is the role's members path ("/owner/members"), used for the link to the full profile. */
export function PersonSheet({ userId, base, onClose }: { userId: string | null; base: string; onClose: () => void }) {
  const directory = useMemberDirectory()
  const p = userId ? directory.data?.find((m) => m.user_id === userId) : undefined
  const lastVisit = useLastVisit(userId)
  return (
    <Sheet open={userId !== null} onClose={onClose} title={p?.full_name ?? 'Member'}>
      {directory.isPending ? (
        <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" label="Loading member" />
      ) : !p ? (
        <p className="py-8 text-center text-base text-muted-foreground">No details for this person.</p>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-4">
            <Avatar name={p.full_name} path={p.avatar_path} big />
            <div className="min-w-0 flex-1">
              <p className="break-words text-xl font-extrabold leading-tight">{p.full_name}</p>
              <p className="mt-2"><RowTag tone={p.member_class === 'ACTIVE' ? 'good' : 'warn'}>{classLabel(p)}</RowTag></p>
            </div>
            <ContactIcons phone={p.phone} name={p.full_name} />
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-base">
            <dt className="text-muted-foreground">Phone</dt><dd className="break-words font-semibold">{p.phone || 'Not saved'}</dd>
            <dt className="text-muted-foreground">Plan</dt>
            <dd className="font-semibold">
              {p.sub_plan ?? 'No plan'}
              {p.sub_end ? `, ends ${shortDate(p.sub_end)}` : ''}
              {p.sub_end && <span className="block text-muted-foreground">{daysLeftLabel(p.sub_end)}</span>}
            </dd>
            <dt className="text-muted-foreground">Last visit</dt>
            <dd className="font-semibold">{lastVisit.isPending ? <Block className="mt-1 h-4 w-24 rounded-md" /> : !lastVisit.data ? 'Not yet' : !lastVisit.data.check_out ? 'Inside now' : shortAgo(lastVisit.data.check_in)}</dd>
          </dl>
          <Link to={`${base}/${p.user_id}`} className={btn('secondary', 'md')}>Open full profile</Link>
        </div>
      )}
    </Sheet>
  )
}
