import { SlideButton } from './SlideButton'
import { SlideWords } from './SlideWords'
import { ArrowClockwise, IdentificationCard, PersonSimpleTaiChi, type Icon } from '@phosphor-icons/react'
import { Block, SplitBar, type Tone } from '@/components/kit'
import { daysBetween, todayIST } from './dates'
import { pickCurrent, useMySubscriptions } from './api'

/** Days left at or under which a running membership shows orange. */
const EXPIRING_DAYS = 7

const STATUS_TEXT: Record<string, string> = {
  ACTIVE: 'Active',
  FROZEN: 'Frozen',
  SCHEDULED: 'Starts soon',
  PENDING_PAYMENT: 'Awaiting payment',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
}

/** True when the membership needs attention now (ending within a week, ended, cancelled, or awaiting payment): Home puts the card at the top then. */
export function useMembershipUrgent() {
  const { data } = useMySubscriptions()
  const sub = pickCurrent(data ?? [])
  if (!sub) return false
  const daysLeft = daysBetween(todayIST(), sub.end_date) + 1
  return sub.status === 'EXPIRED' || sub.status === 'CANCELLED' || sub.status === 'PENDING_PAYMENT' || (sub.status === 'ACTIVE' && daysLeft <= EXPIRING_DAYS)
}

type Sub = NonNullable<ReturnType<typeof useMySubscriptions>['data']>[number]

const dayMonth = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const dayMonthYear = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** Days left as the large figure, over a row of days on the Plan page. `to` makes the card a link (Home) with a button. `sub` picks a plan other than the current one.
 *  Yoga classes left sit in a pill at the top right.
 */
export function MembershipCard({ to, tone = 'orange', icon = IdentificationCard, className = '', sub: given }: { to?: string; tone?: Tone; icon?: Icon; className?: string; sub?: Sub }) {
  const { data, isPending, isLoadingError: isError, refetch } = useMySubscriptions()
  const size = 'hero'

  if (isPending) return <Block tone={tone} size={size} label="Plan" loading className={className} />
  if (isError) return <Block tone={tone} size={size} label="Plan" icon={icon} figure="–" note="Couldn’t load" action={{ label: 'Try again', Icon: ArrowClockwise, onClick: () => void refetch() }} className={className} />

  const sub = given ?? pickCurrent(data)
  if (!sub) return <Block tone={tone} size={size} label="No plan yet" icon={icon} figure="–" note="Ask at the desk" className={className} />

  // Gym plans count free yoga classes; yoga plans have yoga included.
  const classes = sub.status === 'ACTIVE' && sub.plan_kind === 'GYM' ? sub.yoga_classes_left ?? 0 : null
  const today = todayIST()
  const daysLeft = daysBetween(today, sub.end_date) + 1 // end date is inclusive
  const counting = sub.status === 'ACTIVE' && daysLeft > 0
  const total = daysBetween(sub.start_date, sub.end_date) + 1
  const headline = sub.status === 'ACTIVE' ? 'Ended' : STATUS_TEXT[sub.status] ?? sub.status
  // The year only when the date is far enough off to be unclear.
  const day = (d: string) => (Math.abs(daysBetween(today, d)) < 180 ? dayMonth : dayMonthYear).format(new Date(`${d}T00:00:00Z`))
  // What to know or do next, in four words or fewer.
  const foot =
    counting ? `${daysLeft <= EXPIRING_DAYS ? 'Renew by' : 'Ends'} ${day(sub.end_date)}`
    : sub.status === 'ACTIVE' || sub.status === 'EXPIRED' ? 'Renew at the desk'
    : sub.status === 'FROZEN' ? `Ends ${day(sub.end_date)}`
    : sub.status === 'SCHEDULED' ? `Starts ${day(sub.start_date)}`
    : sub.status === 'PENDING_PAYMENT' ? 'Pay at the desk'
    : `Ended ${day(sub.end_date)}`

  // The last week is said on this card, not on one of its own.
  const ending = counting && daysLeft <= EXPIRING_DAYS
  const go = to && (counting && !ending ? 'See plan' : 'How to renew')
  const label = ending ? `${sub.plan_name_snapshot} ends ${daysLeft === 1 ? 'today' : 'soon'}` : sub.plan_name_snapshot

  return (
    <Block
      tone={tone} size={size} icon={icon} label={label} to={to} className={`${to ? 'kit-stack' : ''} ${className}`}
      figure={counting ? String(daysLeft) : undefined}
      unit={counting ? (daysLeft === 1 ? 'day left' : 'days left') : undefined}
      note={counting ? foot : undefined}
      badge={classes !== null && <><PersonSimpleTaiChi size={24} weight="fill" aria-hidden="true" />{classes}<span className="sr-only"> yoga {classes === 1 ? 'class' : 'classes'} left</span></>}
      visual={counting && go ? <SlideButton>{go}</SlideButton>
        // The row of days is for the Plan page; Home shows the count alone.
        : counting && total > 0 ? <SplitBar label="Plan days" legend={false} segments={[{ label: 'Left', value: daysLeft }]} total={total} />
        // A state is a word, not a figure: the dot font would run off the card.
        : counting ? undefined : <SlideWords line={foot} button={go}>{headline}</SlideWords>}
    />
  )
}
