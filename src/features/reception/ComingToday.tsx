import { useState } from 'react'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { Avatar } from '@/components/shared/ListCard'
import { PersonSheet } from '@/components/shared/PersonSheet'
import { Row, RowGroup } from '@/components/kit'
import { shortTime } from '@/lib/short'
import { useComingToday } from './reception-api'
import { plainContact } from './contactPlain'
import { useCapped } from './useCapped'

/** Who said they plan to come today, with the time they gave. Rows open a quick view of the member. */
export function ComingToday({ base, className = '' }: { base: '/reception' | '/owner'; className?: string }) {
  const q = useComingToday()
  const [person, setPerson] = useState<string | null>(null)
  const { shown, more } = useCapped(q.data ?? [], 4)
  if (q.isError) return <p role="alert" className={`text-base ${className}`}>Couldn’t load who is coming. <button onClick={() => q.refetch()} className="min-h-11 underline">Try again</button></p>
  return (
    <>
      <PersonSheet userId={person} base={`${base}/members`} onClose={() => setPerson(null)} />
      <RowGroup title="Coming today" count={q.data?.length} loading={q.isPending} empty="No one planned yet" className={className}>
        {shown.map((v) => (
          <Row
            key={v.id}
            title={v.name}
            line={v.expected_at ? shortTime(v.expected_at) : 'Yoga class'}
            avatar={<Avatar name={v.name} />}
            onClick={() => setPerson(v.member_user_id)}
            menu={<span className={plainContact}><ContactIcons phone={v.phone} name={v.name} /></span>}
          />
        ))}
        {more}
      </RowGroup>
    </>
  )
}
