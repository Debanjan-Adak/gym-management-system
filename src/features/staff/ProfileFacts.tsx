import type { ReactNode } from 'react'
import { DotText } from '@/components/shared/Figure'
import { fitSize } from '@/components/shared/ListCard'
import { TILE_LABEL, TILE_LOADING } from '@/components/shared/StatTile'
import { addDays, DAY_LETTERS, DAY_NAMES, istParts, todayIst } from '@/features/owner/ist'
import { useMemberRecent } from '@/features/owner/people-api'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { useMemberInvoices } from './billing-api'
import type { DirectoryRow } from './members-api'
import { useMemberSubscriptions } from './staff-api'

// A member at a glance for staff, as four chart tiles under the profile header: where the membership stands on its
// timeline, the last 30 days of visits, which weekdays they come, and what is billed against what is paid.
// Same parts as the summary tiles (DESIGN.md › Figure tiles): label top left, dot-font figure at the bottom, 16/20px
// padding, 8px gaps. The chart sits between them. Each tile opens the tab with the full detail.
// Each tile has its own Overview colour so they tell apart at a glance: membership green (red when it ends within a
// week), dues orange, visits paper, usual days yellow.

type Tab = 'profile' | 'money' | 'visits'
// The owner Overview's tile colours (StatTile TONE): green, orange, paper, yellow, and its red for a warning.
const TONE = {
  green: 'bg-[var(--occ-low-bg)] text-[var(--occ-fg)]',
  orange: 'bg-accent text-accent-foreground',
  paper: 'bg-tile-paper text-tile-paper-fg',
  yellow: 'bg-[var(--occ-mid-bg)] text-[var(--occ-fg)]',
  red: 'bg-[var(--occ-full-bg)] text-[var(--occ-fg)]',
} as const

function VizTile({ label, figure, caption, tone = 'paper', className = '', onClick, loading, children }: {
  loading?: boolean; label: string; figure?: string; caption?: ReactNode; tone?: keyof typeof TONE; className?: string; onClick?: () => void; children: ReactNode
}) {
  const body = (
    <>
      <span className={TILE_LABEL}>{label}</span>
      <span className="mt-3 flex min-h-0 flex-1 flex-col justify-center">{children}</span>
      <span className="mt-3 flex items-end justify-between gap-3">
        {figure ? <span className="dot-num whitespace-nowrap" style={{ fontSize: fitSize(figure), marginBlock: 0 }}><DotText value={figure} /></span> : <span />}
        {caption && <span className="mb-1 min-w-0 truncate text-right text-sm font-semibold opacity-80">{caption}</span>}
      </span>
    </>
  )
  const cls = `@container flex min-h-44 min-w-0 flex-col rounded-[var(--radius-lg)] p-4 text-left [--strip-cap:3.5rem] lg:min-h-52 lg:p-5 lg:[--strip-cap:4.5rem] ${TONE[tone]} ${className}`
  // Loading: the Overview's tile skeleton, the whole tile in its colour with one sweep, content hidden.
  if (loading) return <div role="status" aria-busy="true" aria-label={`Loading ${label}`} className={`${cls} ${TILE_LOADING}`}>{body}</div>
  return onClick
    ? <button type="button" onClick={onClick} className={`${cls} min-h-0 transition-[filter,transform] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-105 active:scale-[0.99]`}>{body}</button>
    : <div className={cls}>{body}</div>
}

const dayMs = 86_400_000
const dayNum = (d: string) => Date.parse(`${d}T00:00:00Z`) / dayMs

export function ProfileFacts({ member, onOpen }: { member: DirectoryRow; onOpen?: (tab: Tab) => void }) {
  const recent = useMemberRecent(member.user_id, 30)
  const subs = useMemberSubscriptions(member.user_id)
  const bills = useMemberInvoices(member.user_id)
  const open = (t: Tab) => onOpen && (() => onOpen(t))
  const today = todayIst()

  // Membership: the running (or frozen, or next) plan on a start-to-end line with today marked.
  const sub = (subs.data ?? []).find((s) => s.status === 'ACTIVE' || s.status === 'FROZEN') ?? (subs.data ?? []).find((s) => s.status === 'SCHEDULED')
  const span = sub ? Math.max(1, dayNum(sub.end_date) - dayNum(sub.start_date) + 1) : 1
  const used = sub ? Math.min(span, Math.max(0, dayNum(today) - dayNum(sub.start_date) + 1)) : 0
  const left = sub ? Math.max(0, dayNum(sub.end_date) - dayNum(today) + 1) : 0
  const ending = !!sub && sub.status === 'ACTIVE' && left <= 7

  // Visits: one cell per day for the last 30 days, and visits per weekday.
  const days = new Set<string>()
  const perDow = [0, 0, 0, 0, 0, 0, 0]
  let last: string | null = null
  for (const r of recent.data ?? []) {
    const p = istParts(r.check_in)
    days.add(p.date)
    perDow[p.dow] += 1
    if (!last || r.check_in > last) last = r.check_in
  }
  const strip = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29))
  const top = Math.max(...perDow)
  const best = top ? DAY_NAMES[perDow.indexOf(top)] : null

  // Money: everything billed (not voided) against what has been paid.
  const live = (bills.data ?? []).filter((b) => !b.voided_at)
  const billed = live.reduce((s, b) => s + Number(b.total), 0)
  const paid = live.reduce((s, b) => s + Math.min(Number(b.total), Number(b.amount_paid)), 0)
  const due = Math.max(0, billed - paid)

  const wait = (q: { isPending: boolean }) => q.isPending

  return (
    <div className="mb-6 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
      <VizTile
        label="Membership"
        loading={subs.isPending}
        tone={ending ? 'red' : 'green'}
        className="col-span-2"
        figure={wait(subs) ? '–' : !sub ? undefined : sub.status === 'SCHEDULED' ? `${dayNum(sub.start_date) - dayNum(today)} d` : `${left} d`}
        caption={wait(subs) ? undefined : !sub ? 'Sell one in Profile' : sub.status === 'SCHEDULED' ? 'until it starts' : sub.status === 'FROZEN' ? 'left, frozen' : 'left'}
        onClick={open('profile')}
      >
        {sub ? (
          <span className="block">
            <span className="block truncate text-base font-bold">{sub.plan_name_snapshot}</span>
            <span className="relative mt-3 block h-3 overflow-hidden rounded-full bg-current/15" role="img" aria-label={`${used} of ${span} days used`}>
              <span className="absolute inset-y-0 left-0 rounded-full bg-current" style={{ width: `${(used / span) * 100}%` }} />
            </span>
            <span className="mt-2 flex justify-between text-sm font-semibold opacity-80">
              <span>{shortDate(`${sub.start_date}T00:00:00+05:30`)}</span>
              <span>{shortDate(`${sub.end_date}T00:00:00+05:30`)}</span>
            </span>
          </span>
        ) : (
          <span className="text-2xl font-black leading-tight">{wait(subs) ? '' : 'No membership'}</span>
        )}
      </VizTile>

      <VizTile
        label="Dues"
        loading={bills.isPending}
        tone="orange"
        className="col-span-2 sm:col-span-1"
        figure={wait(bills) ? '–' : formatINR(due)}
        caption={wait(bills) ? undefined : due > 0 ? 'to collect' : 'nothing owed'}
        onClick={open('money')}
      >
        {billed > 0 ? (
          <span className="block">
            <span className="block h-3 overflow-hidden rounded-full bg-current/15" role="img" aria-label={`${formatINR(paid)} paid of ${formatINR(billed)}`}>
              <span className="block h-full rounded-full bg-current" style={{ width: `${(paid / billed) * 100}%` }} />
            </span>
            <span className="mt-2 block truncate text-sm font-semibold opacity-80">{formatINR(paid)} paid of {formatINR(billed)}</span>
          </span>
        ) : (
          <span className="text-sm font-semibold opacity-80">{wait(bills) ? '' : 'No bills yet'}</span>
        )}
      </VizTile>

      <VizTile
        label="Visits, last 30 days"
        loading={recent.isPending}
        className="col-span-2"
        figure={wait(recent) ? '–' : String(days.size)}
        caption={wait(recent) ? undefined : last ? `last seen ${shortAgo(last)}` : 'not seen yet'}
        onClick={open('visits')}
      >
        {/* One cell a day, oldest on the left, today on the right. */}
        <span className="grid grid-cols-[repeat(30,minmax(0,1fr))] gap-[3px]" role="img" aria-label={`In the gym on ${days.size} of the last 30 days`}>
          {strip.map((d) => (
            <span key={d} className={`aspect-[1/2] rounded-[3px] ${days.has(d) ? 'bg-[var(--visit)]' : 'bg-current/12'}`} />
          ))}
        </span>
        <span className="mt-2 flex justify-between text-sm font-semibold opacity-80">
          <span>{shortDate(`${strip[0]}T00:00:00+05:30`)}</span>
          <span>Today</span>
        </span>
      </VizTile>

      <VizTile
        label="Usual days"
        loading={recent.isPending}
        tone="yellow"
        className="col-span-2 sm:col-span-1"
        figure={wait(recent) ? '–' : String(top)}
        caption={wait(recent) ? undefined : best ? `visits on ${best}` : 'no visits'}
        onClick={open('visits')}
      >
        <span className="grid h-16 grid-cols-7 items-end gap-1.5 lg:h-20" role="img" aria-label={perDow.map((n, i) => `${DAY_NAMES[i]} ${n}`).join(', ')}>
          {perDow.map((n, i) => (
            <span key={i} className="flex h-full flex-col justify-end gap-1">
              <span className={`block rounded-[3px] ${n === top && top ? 'bg-current' : 'bg-current/25'}`} style={{ height: `${top ? Math.max(6, (n / top) * 100) : 6}%` }} />
            </span>
          ))}
        </span>
        <span className="mt-1 grid grid-cols-7 gap-1.5 text-center text-xs font-semibold opacity-70" aria-hidden="true">
          {DAY_LETTERS.map((l, i) => <span key={i}>{l}</span>)}
        </span>
      </VizTile>
    </div>
  )
}
