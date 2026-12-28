import { useState } from 'react'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { Avatar } from '@/components/shared/ListCard'
import { PersonSheet } from '@/components/shared/PersonSheet'
import { Row, RowGroup } from '@/components/kit'
import { shortTime } from '@/lib/short'
import { ComingHours } from '../member/ComingHours'
import { stillComing } from '../member/coming-hours'
import { useNow } from '@/lib/useNow'
import { useComingToday } from './reception-api'
import { plainContact } from './contactPlain'
import { useCapped } from './useCapped'

/** How many are still to come by hour, then who they are, with the time each gave. Rows open a quick view of the member. */
export function ComingToday({ base, className = '' }: { base: '/reception' | '/owner'; className?: string }) {
  const q = useComingToday()
  const [person, setPerson] = useState<string | null>(null)
  const now = useNow()
  const coming = (q.data ?? []).filter((v) => stillComing(v.expected_at, now))
  const { shown, more } = useCapped(coming, 4)
  return (
    <div className={`flex min-w-0 flex-col gap-4 ${className}`}>
      <PersonSheet userId={person} base={`${base}/members`} onClose={() => setPerson(null)} />
      {/* The owner's tab sits under a tile that already gives the count. */}
      <ComingHours bare={base === '/owner'} yoga={coming.filter((v) => !v.expected_at).length} />
      {q.isLoadingError ? <p role="alert" className="text-base">Couldn’t load who is coming. <button onClick={() => q.refetch()} className="min-h-11 underline">Try again</button></p> :
      // With nobody, the card above already says so.
      (q.isPending || coming.length > 0) && <RowGroup title="Who is coming" loading={q.isPending}>
        {shown.map((v) => (
          <Row
            key={v.id}
            mark={v.expected_at ? shortTime(v.expected_at) : 'Yoga class'}
            title={v.name}
            line={v.expected_at ? shortTime(v.expected_at) : 'Yoga class'}
            avatar={<Avatar name={v.name} />}
            onClick={() => setPerson(v.member_user_id)}
            menu={<span className={plainContact}><ContactIcons phone={v.phone} name={v.name} /></span>}
          />
        ))}
        {more}
      </RowGroup>}
    </div>
  )
}
