import { useState } from 'react'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { Avatar } from '@/components/shared/ListCard'
import { Unavailable } from '@/components/shared/Unavailable'
import { Sheet } from '@/components/shared/Sheet'
import { PersonSheet } from '@/components/shared/PersonSheet'
import { Row, RowGroup } from '@/components/kit'
import { shortTime } from '@/lib/short'
import { ComingHours } from '../member/ComingHours'
import { stillComing } from '../member/coming-hours'
import { useNow } from '@/lib/useNow'
import { useComingToday } from './reception-api'
import { plainContact } from './contactPlain'
import { useCapped } from './useCapped'

/** How many are still to come by hour, and who they are with the time each gave: under it for the owner, in a window from the Desk.
 *  Rows open a quick view of the member. */
export function ComingToday({ base, className = '' }: { base: '/reception' | '/owner'; className?: string }) {
  const q = useComingToday()
  const [person, setPerson] = useState<string | null>(null)
  const [names, setNames] = useState(false)
  const now = useNow()
  const coming = (q.data ?? []).filter((v) => stillComing(v.expected_at, now))
  const { shown, more } = useCapped(coming, 4)
  const list = q.isLoadingError ? <Unavailable error={q.error} onRetry={() => void q.refetch()} /> :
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
    </RowGroup>
  const yoga = coming.filter((v) => !v.expected_at).length
  const sheet = <PersonSheet userId={person} base={`${base}/members`} onClose={() => setPerson(null)} />
  // The Desk shows the count and the hours; a click names them.
  if (base === '/reception') return (
    <>
      <ComingHours yoga={yoga} onOpen={coming.length > 0 || q.isLoadingError ? () => setNames(true) : undefined} />
      <Sheet open={names} onClose={() => setNames(false)} title="Coming today">{list}</Sheet>
      {sheet}
    </>
  )
  return (
    <div className={`flex min-w-0 flex-col gap-4 ${className}`}>
      {sheet}
      {/* The owner's tab sits under a tile that already gives the count. */}
      <ComingHours bare yoga={yoga} />
      {list}
    </div>
  )
}
