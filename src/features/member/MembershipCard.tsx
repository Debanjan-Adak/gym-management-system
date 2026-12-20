import { IdentificationCard } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { Figure } from '@/components/shared/Figure'
import { TILE_LABEL, TileFoot } from '@/components/shared/StatTile'
import { PlanKindIcon } from '@/components/shared/PlanKindIcon'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { daysBetween, shortDate, todayIST } from './dates'
import { pickCurrent, useMySubscriptions } from './api'
import { btn } from '@/components/shared/styles'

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

/** How much of the plan is left, as a ring at the right of the figure (the reference's big round shape). */
function Ring({ left, total }: { left: number; total: number }) {
  const share = total > 0 ? Math.min(1, Math.max(0, left / total)) : 0
  const r = 36
  const c = 2 * Math.PI * r
  return (
    <svg aria-hidden="true" viewBox="0 0 96 96" className="absolute right-0 top-1/2 size-24 -translate-y-1/2 -rotate-90 lg:size-32">
      <circle cx="48" cy="48" r={r} fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="12" />
      <circle cx="48" cy="48" r={r} fill="none" stroke="currentColor" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${c * share} ${c}`} />
    </svg>
  )
}

export function MembershipCard() {
  const { data, isPending, isError, refetch } = useMySubscriptions()

  if (isPending) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" />
  if (isError) {
    return (
      <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
        <p className="font-semibold">Couldn’t load your membership</p>
        <button onClick={() => refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
      </div>
    )
  }

  const sub = pickCurrent(data)
  if (!sub) {
    return (
      <section className="tile-hero rounded-[var(--radius-lg)] bg-[var(--ref-pink)] p-4 text-[var(--occ-fg)] lg:p-6">
        <h2 className="text-2xl font-black">No membership yet</h2>
        <p className="mt-2 text-sm">Ask at the front desk to start one</p>
      </section>
    )
  }

  const today = todayIST()
  const daysLeft = daysBetween(today, sub.end_date) + 1 // end date is inclusive
  const counting = sub.status === 'ACTIVE' && daysLeft > 0
  // White while valid, orange in the last week, red once ended; other states take their status colour. Pastel fills with dark text, like every tile.
  const tone =
    sub.status === 'EXPIRED' || sub.status === 'CANCELLED' || (sub.status === 'ACTIVE' && daysLeft <= 0) ? 'bad'
    : sub.status === 'ACTIVE' ? (daysLeft <= EXPIRING_DAYS ? 'soon' : 'good')
    : sub.status === 'PENDING_PAYMENT' ? 'soon'
    : 'info'
  const headline =
    sub.status === 'ACTIVE' ? (daysLeft > 0 ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left` : 'Ended')
    : sub.status === 'FROZEN' ? 'Frozen'
    : STATUS_TEXT[sub.status] ?? sub.status
  const day = (d: string) => shortDate(`${d}T00:00:00+05:30`)
  // The footer adds the date and what to do next; it never repeats the headline.
  const foot =
    counting ? `Active, ends ${day(sub.end_date)}`
    : sub.status === 'ACTIVE' ? 'Renew at the front desk'
    : sub.status === 'FROZEN' ? `Ends ${day(sub.end_date)}`
    : sub.status === 'SCHEDULED' ? `Starts ${day(sub.start_date)}`
    : sub.status === 'EXPIRED' ? `Ended ${day(sub.end_date)}, renew at the front desk`
    : sub.status === 'PENDING_PAYMENT' ? 'Pay at the front desk to start'
    : `Ended ${day(sub.end_date)}`
  // Gym plans: free yoga classes for Sundays; yoga plans say which days they cover.
  const extra = sub.plan_kind === 'GYM' && sub.yoga_classes_left > 0 ? ` · ${sub.yoga_classes_left} free yoga ${sub.yoga_classes_left === 1 ? 'class' : 'classes'}`
    : sub.plan_kind === 'YOGA' ? ' · Sat and Sun' : ''

  return (
    <section className={`tile flex flex-col rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] lg:p-4 ${tone === 'good' ? 'bg-white' : tone === 'soon' ? 'bg-[var(--ref-orange)]' : tone === 'bad' ? 'bg-[var(--ref-red)]' : 'bg-[var(--ref-blue)]'}`}>
      <div className="flex h-6 items-center justify-between gap-3">
        <p className={`${TILE_LABEL} gap-2 opacity-90`}><PlanKindIcon kind={sub.plan_kind} size={16} />{sub.plan_name_snapshot}</p>
        <Link to="/member/card" className="-my-2 -mr-2 inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-current/10">
          <IdentificationCard size={18} aria-hidden="true" />
          My card
        </Link>
      </div>
      {counting ? (
        <div className="relative">
          <Figure value={String(daysLeft)} unit={daysLeft === 1 ? 'day left' : 'days left'} />
          <Ring left={daysLeft} total={sub.duration_days_snapshot} />
        </div>
      ) : (
        // A word, not a number: regular display type in the zone the number would use, so the tile keeps its shape.
        <div className="mt-auto flex h-[5.5rem] items-end pt-4 lg:h-[7rem]">
          <p className="text-4xl font-black leading-none lg:text-5xl" style={{ marginBottom: '-0.15em' }}>{headline}</p>
        </div>
      )}
      <TileFoot>
        <p className="text-xs opacity-80 lg:text-sm">{foot}{counting ? extra : ''}</p>
      </TileFoot>
    </section>
  )
}
