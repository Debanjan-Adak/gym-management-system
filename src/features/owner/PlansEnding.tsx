import { WhatsappLogo } from '@phosphor-icons/react'
import { useState } from 'react'
import { Row, RowGroup } from '@/components/kit'
import { Avatar } from '@/components/shared/ListCard'
import { Unavailable } from '@/components/shared/Unavailable'
import { btn } from '@/components/shared/styles'
import { waHref } from '@/lib/contact'
import { useGymName } from '../staff/comms/useGymName'
import { planText } from '../staff/comms/wa-text'
import { useDirectory } from './api'
import { useMemberClasses } from './dashboard-api'
import { endingSoon, endsIn } from './plans-ending'

/** Plans ending within 15 days, for the owner and the front desk: who, when, and one tap to tell them. Shows only when there is one. */
export function PlansEnding({ to = (id: string) => `/owner/members/${id}` }: { /** Where a row goes. */ to?: (memberId: string) => string }) {
  const classes = useMemberClasses()
  const people = useDirectory()
  const gym = useGymName()
  const [all, setAll] = useState(false)
  if (classes.isLoadingError) return <Unavailable error={classes.error} onRetry={() => void classes.refetch()} />
  const ending = endingSoon(classes.data ?? [])
  if (ending.length === 0) return null
  return (
    <div id="at-risk" className="grid min-w-0 grid-cols-1 scroll-mt-4">
      <RowGroup title="Plans ending">
        {(all ? ending : ending.slice(0, 5)).map((m) => {
          const person = people.data?.get(m.user_id)
          const wa = waHref(person?.phone, planText(m.full_name, m.plan_name, m.days_left, gym))
          return (
            <Row key={m.user_id} to={to(m.user_id)} avatar={<Avatar name={m.full_name} path={person?.avatar_path} />}
              title={m.full_name || 'Member'} line={endsIn(m.days_left)}
              // Without a number the place stays, so the column holds.
              menu={wa ? (
                <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${m.full_name ?? 'this member'}`} className="kit-press grid size-12 shrink-0 place-items-center">
                  <WhatsappLogo size={28} weight="fill" aria-hidden="true" />
                </a>
              ) : <span className="size-12 shrink-0" />} />
          )
        })}
      </RowGroup>
      {ending.length > 5 && <button type="button" onClick={() => setAll((v) => !v)} className={btn('secondary', 'lg', 'mt-2 w-full')}>{all ? 'Show fewer' : `Show all ${ending.length}`}</button>}
    </div>
  )
}
