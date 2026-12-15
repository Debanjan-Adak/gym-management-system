import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { shortTime } from '@/lib/short'
import { useComingToday } from './reception-api'

/** Who said they plan to come today, with the time they gave. Rows open the member. */
export function ComingToday({ base }: { base: '/reception' | '/owner' }) {
  const q = useComingToday()
  if (q.isPending) return <ListSkeleton rows={3} />
  if (q.isError) return <p role="alert" className="text-sm">Couldn&apos;t load who is coming. <button onClick={() => q.refetch()} className="underline">Try again</button></p>
  return (
    <ListCard title={`Coming today (${q.data.length})`} empty={q.data.length === 0 ? 'Nobody has said they plan to come yet' : undefined}>
      {q.data.map((v) => (
        <CompactRow
          key={v.id}
          to={`${base}/members/${v.member_user_id}`}
          avatar={<Avatar name={v.name} />}
          title={v.name}
          phone={v.phone}
          meta={`Around ${shortTime(v.expected_at)}`}
        />
      ))}
    </ListCard>
  )
}
