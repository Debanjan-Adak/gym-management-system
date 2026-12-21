import { useState } from 'react'
import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { PersonSheet } from '@/components/shared/PersonSheet'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { shortTime } from '@/lib/short'
import { useComingToday } from './reception-api'

/** Who said they plan to come today, with the time they gave. Rows open a quick view of the member. */
export function ComingToday({ base }: { base: '/reception' | '/owner' }) {
  const q = useComingToday()
  const [person, setPerson] = useState<string | null>(null)
  if (q.isPending) return <ListSkeleton rows={3} />
  if (q.isError) return <p role="alert" className="text-sm">Couldn&apos;t load who is coming. <button onClick={() => q.refetch()} className="underline">Try again</button></p>
  return (
    <>
      <PersonSheet userId={person} base={`${base}/members`} onClose={() => setPerson(null)} />
      <ListCard title={`Coming today (${q.data.length})`} empty={q.data.length === 0 ? 'Nobody has said they plan to come yet' : undefined}>
        {q.data.map((v) => (
          <CompactRow
            key={v.id}
            onSelect={() => setPerson(v.member_user_id)}
            avatar={<Avatar name={v.name} />}
            title={v.name}
            phone={v.phone}
            meta={`Around ${shortTime(v.expected_at)}`}
          />
        ))}
      </ListCard>
    </>
  )
}
