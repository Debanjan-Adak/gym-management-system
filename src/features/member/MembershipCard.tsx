import { IdentificationCard } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { Figure } from '@/components/shared/Figure'
import { TILE_LABEL, TileFoot } from '@/components/shared/StatTile'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { daysBetween, shortDate, todayIST } from './dates'
import { pickCurrent, useMySubscriptions } from './api'

const STATUS_TEXT: Record<string, string> = {
  ACTIVE: 'Active',
  FROZEN: 'Frozen',
  SCHEDULED: 'Starts soon',
  PENDING_PAYMENT: 'Awaiting payment',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
}

export function MembershipCard() {
  const { data, isPending, isError, refetch } = useMySubscriptions()

  if (isPending) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" />
  if (isError) {
    return (
      <div role="alert" className="rounded-[var(--radius-lg)] border p-5">
        <p className="font-semibold">Couldn't load your membership</p>
        <button onClick={() => refetch()} className="mt-3 rounded-full border px-5 text-sm">Try again</button>
      </div>
    )
  }

  const sub = pickCurrent(data)
  if (!sub) {
    return (
      <section className="tile-hero rounded-[var(--radius-lg)] bg-tile-sand p-5 text-tile-sand-fg lg:p-7">
        <p className="text-sm opacity-70">Membership</p>
        <h2 className="mt-1 text-2xl font-black">No membership yet</h2>
        <p className="mt-2 text-sm">Ask at the front desk to start one.</p>
      </section>
    )
  }

  const today = todayIST()
  const daysLeft = daysBetween(today, sub.end_date) + 1 // end date is inclusive
  const running = sub.status === 'ACTIVE' || sub.status === 'FROZEN'
  const counting = sub.status === 'ACTIVE' && daysLeft > 0
  const headline =
    sub.status === 'ACTIVE' ? (daysLeft > 0 ? `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left` : 'Ends today')
    : sub.status === 'FROZEN' ? 'Frozen'
    : STATUS_TEXT[sub.status] ?? sub.status

  return (
    <section className="tile flex flex-col rounded-[var(--radius-lg)] bg-tile-paper p-4 text-tile-paper-fg lg:p-5">
      <div className="flex h-6 items-center justify-between gap-3">
        <p className={`${TILE_LABEL} opacity-90`}>{sub.plan_name_snapshot}</p>
        <Link to="/member/card" className="-my-2 -mr-2 inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold hover:bg-current/10">
          <IdentificationCard size={18} aria-hidden="true" />
          My card
        </Link>
      </div>
      {counting ? (
        <Figure hero value={String(daysLeft)} suffix={<span className="ml-2 whitespace-nowrap text-[1.75rem] tracking-[-0.02em] opacity-80 lg:text-[2.25rem]">{daysLeft === 1 ? 'day' : 'days'} left</span>} />
      ) : (
        <Figure value={headline} />
      )}
      <TileFoot>
        <p className="text-xs opacity-80 lg:text-sm">
          {STATUS_TEXT[sub.status] ?? sub.status}
          {running || sub.status === 'SCHEDULED' ? ` · ${sub.status === 'SCHEDULED' ? 'starts' : 'ends'} ${shortDate(`${sub.status === 'SCHEDULED' ? sub.start_date : sub.end_date}T00:00:00+05:30`)}` : ''}
        </p>
      </TileFoot>
    </section>
  )
}
