import { ClipboardText, Fingerprint, ArrowRight, Plus, UserPlus, Wallet, WhatsappLogo } from '@phosphor-icons/react'
import { MarkrTile } from './MarkrAnalysis'
import { useEffect, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Block, PageHead, PillBars, Row, RowGroup, SplitBar } from '@/components/kit'
import { Avatar } from '@/components/shared/ListCard'
import { Dropdown } from '@/components/shared/Dropdown'
import { QuickTile, QuickTiles } from '@/components/shared/QuickTile'
import { TONE } from '@/components/shared/StatTile'
import { Block as Skel } from '@/components/shared/Skeleton'
import { useGymProfile } from '@/features/public/api'
import { formatINR } from '@/lib/format'
import { useExpectedArrivals } from '../member/api'
import { useOverview, useRevenueSeries, type Grain } from './api'
import { addDays, todayIst } from './ist'
import { usePaymentsInRange } from './finance-api'
import { attention, type AttentionKey } from './reports/attention'
import { useBirthdaysToday, useMemberClasses, useMemberCounts, useToday, whatsAppWishLink } from './dashboard-api'
import { BusyHoursTile } from './UtilizationChart'

const dash = '–'

const LABEL: Record<Grain, (d: Date) => string> = {
  day: (d) => String(d.getUTCDate()),
  week: (d) => String(d.getUTCDate()),
  month: (d) => d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }),
  year: (d) => `'${String(d.getUTCFullYear()).slice(2)}`,
}
const PERIODS = [
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
] as const
const PERIOD_NOTE: Record<Grain, string> = { day: 'Today', week: 'This week', month: 'This month', year: 'This year' }

/** The money slab: revenue after repair costs for the current day / week / month / year, with the last six as bars. */
function RevenueHero() {
  const [grain, setGrain] = useState<Grain>('month')
  const { data, isPending, isError } = useRevenueSeries(grain, 6)
  const row = data?.[data.length - 1]
  const prev = data && data.length > 1 ? data[data.length - 2] : undefined
  const netOf = (r: { revenue: number | string; repair_cost: number | string }) => Number(r.revenue) - Number(r.repair_cost)
  const change = row && prev && netOf(prev) !== 0 ? Math.round(((netOf(row) - netOf(prev)) / Math.abs(netOf(prev))) * 100) : null
  const value = isPending || isError || !row ? dash : formatINR(netOf(row))
  return (
    <div className="relative col-span-full grid min-w-0">
      <Block
        tone="blue" size="hero" label="Net revenue" to="/owner/payments" loading={isPending} figure={value} className="max-lg:[&_.kit-figure-col]:pt-4 max-lg:pt-6"
        note={isError ? 'Couldn’t load' : change === null ? PERIOD_NOTE[grain] : `${change >= 0 ? 'Up' : 'Down'} ${Math.abs(change)}%`}
        visual={data && data.length > 1 && <PillBars size="lg" caption="Net revenue by period" format={formatINR} data={data.map((r) => ({ label: LABEL[grain](new Date(`${String(r.bucket).slice(0, 10)}T00:00:00Z`)), value: netOf(r) }))} />}
      />
      <div className="absolute right-4 top-3 z-10 rounded-full bg-black/10 px-3 text-[var(--occ-fg)]">
        <Dropdown label="Revenue period" value={grain} options={[...PERIODS]} onChange={setGrain} align="right" />
      </div>
    </div>
  )
}

/** Today's money and visits, who is inside, and members: four ink blocks with one number size. */
function SmallFigures() {
  const overview = useOverview()
  const today = useToday()
  const arrivals = useExpectedArrivals()
  const planned = arrivals.data?.reduce((sum, r) => sum + r.planned_count, 0)
  const t = today.data
  const o = overview.data
  const collected = t ? formatINR(t.collected) : dash
  const visits = t ? String(t.visits) : dash
  const inside = o?.occupancy == null ? dash : String(o.occupancy)
  const active = o?.activeSubs == null ? dash : String(o.activeSubs)
  const capacity = o?.capacity ?? null
  const fit = [collected, visits, inside, active].reduce((a, b) => (b.length > a.length ? b : a))
  const failed = today.isError ? 'Couldn’t load' : undefined
  return (
    <>
      <Block label="Collected today" to="/owner/payments" loading={today.isPending} figure={collected} fit={fit} note={failed} />
      <Block label="Visits today" to="/owner/attendance" loading={today.isPending} figure={visits} fit={fit} note={failed} />
      <Block label="Inside now" to="/owner/attendance" loading={overview.isPending} figure={inside} fit={fit}
        note={planned ? `${planned} coming today` : capacity ? undefined : 'Capacity not set'}
        visual={capacity && o?.occupancy != null ? <SplitBar legend={false} label={`Room used, of ${capacity}`} total={capacity} segments={[{ label: 'Inside', value: o.occupancy }]} /> : undefined} />
      <Block label="Active members" to="/owner/members" loading={overview.isPending} figure={active} fit={fit} />
    </>
  )
}

/** The jobs the owner opens most, as small squares. */
function QuickTools() {
  return (
    <QuickTiles label="Quick tools">
      <QuickTile to="/owner/invitations?add=1" label="Add member" icon={UserPlus} tone={TONE.refOrange} />
      <QuickTile to="/owner/registrations" label="Registrations" icon={ClipboardText} tone={TONE.refLilac} />
      <QuickTile to="/owner/attendance" label="Attendance" icon={Fingerprint} tone={TONE.refPink} />
      <QuickTile to="/owner/payments" label="Payments" icon={Wallet} tone={TONE.refYellow} />
    </QuickTiles>
  )
}

const ATTENTION_TO: Record<AttentionKey, string> = {
  registrations: '/owner/registrations',
  payments: '/owner/payments',
  plans: '#at-risk',
  complaints: '/owner/complaints',
}
const ATTENTION_LABEL: Record<AttentionKey, string> = { registrations: 'Registrations', payments: 'Payments to verify', plans: 'Plans ending', complaints: 'Complaints' }

/** What needs the owner, first on the page: one ink group of short rows. On a PC it sits on the quick tools' line. */
function Attention() {
  const overview = useOverview()
  const counts = useMemberCounts()
  // Payments still marked pending, from the last year.
  const day = todayIst()
  const payments = usePaymentsInRange({ from: addDays(day, -365), to: day })
  const box = 'min-w-0 rounded-[var(--radius-lg)] lg:order-2 lg:min-h-34 lg:flex-1'
  if (overview.isPending || counts.isPending || payments.isPending) {
    return <div role="status" aria-busy="true" aria-label="Loading what needs you" className={`skeleton min-h-34 ${box}`} />
  }
  const c = counts.data
  const { items, unknown } = attention({
    registrations: overview.data?.pendingRegs,
    payments: payments.data?.filter((p) => p.status === 'PENDING').length,
    plans: c ? c.ends_0_3 + c.ends_4_7 : undefined,
    complaints: overview.data?.openComplaints,
  })
  const retry = () => { overview.refetch(); counts.refetch(); payments.refetch() }
  const row = 'kit-row flex min-h-11 w-full items-center gap-3 text-left'
  return (
    <section aria-label="Needs you" className={`kit-tone-ink kit-card px-4 py-3 ${box}`}>
      <h2 className="text-lg font-extrabold leading-6">Needs you</h2>
      {items.length > 0 ? (
        <ul className="mt-1 grid grid-cols-1 gap-x-4 lg:grid-cols-2">
          {items.map((i) => {
            const to = ATTENTION_TO[i.key]
            const body = (
              <>
                <span className="dot-num w-12 shrink-0 text-3xl leading-none">{i.count}</span>
                <span className="min-w-0 truncate text-base font-bold">{ATTENTION_LABEL[i.key]}</span>
              </>
            )
            return (
              <li key={i.key} className="min-w-0">
                {to.startsWith('#')
                  ? <button type="button" onClick={() => document.getElementById(to.slice(1))?.scrollIntoView({ block: 'start', behavior: 'smooth' })} className={row}>{body}</button>
                  : <Link to={to} className={row}>{body}</Link>}
              </li>
            )
          })}
        </ul>
      ) : !unknown.length && <p className="kit-note mt-2 text-base">Nothing waiting</p>}
      {unknown.length > 0 && (
        <p role="alert" className="kit-note text-base">Couldn’t check everything. <button onClick={retry} className="min-h-11 underline">Try again</button></p>
      )}
    </section>
  )
}

const shortDay = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

/** Plans ending soon and today's birthdays. Each list shows only when it has something; side by side on a PC. */
function People() {
  const classes = useMemberClasses()
  const counts = useMemberCounts().data
  const birthdays = useBirthdaysToday()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const [all, setAll] = useState(false)
  const risky = (classes.data ?? []).filter((m) => m.member_class === 'ACTIVE' && m.days_left >= 0 && m.days_left <= 7).sort((a, b) => a.days_left - b.days_left)
  const later = counts?.ends_8_15 ?? 0
  const born = birthdays.data ?? []
  const ending = classes.isError || risky.length > 0 || later > 0
  const wishing = birthdays.isError || born.length > 0
  if (!ending && !wishing) return null
  const link = 'kit-row flex min-h-12 w-full items-center justify-between gap-2 text-left text-base font-bold'
  return (
    <div className={`grid grid-cols-1 gap-[var(--tile-gap)] ${ending && wishing ? 'lg:grid-cols-2' : ''}`}>
      {ending && (
        <div id="at-risk" className="grid min-w-0 grid-cols-1 scroll-mt-4">
          <RowGroup title="Plans ending" count={risky.length} empty={classes.isError ? 'Couldn’t load' : 'None this week'}
            action={{ label: 'View all members ending soon', Icon: ArrowRight, to: '/owner/members?show=ends-0-3' }}>
            {(all ? risky : risky.slice(0, 5)).map((m) => (
              <Row key={m.user_id} to={`/owner/members/${m.user_id}`} avatar={<Avatar name={m.full_name} />} title={m.full_name || 'Member'}
                line={`${m.plan_name} · ends ${shortDay(m.end_date)}`} status={{ label: m.days_left === 0 ? 'Today' : m.days_left === 1 ? '1 day' : `${m.days_left} days`, tone: m.days_left <= 3 ? 'bad' : 'warn' }} />
            ))}
            {risky.length > 5 && <li><button type="button" onClick={() => setAll((v) => !v)} className={link}>{all ? 'Show fewer' : `Show all ${risky.length}`}</button></li>}
            {later > 0 && <li><Link to="/owner/members?show=ends-8-15" className={link}>{later} more within 15 days<ArrowRight size={20} weight="bold" aria-hidden="true" /></Link></li>}
          </RowGroup>
        </div>
      )}
      {wishing && (
        <RowGroup title="Birthdays" count={born.length} empty="Couldn’t load">
          {born.map((b) => {
            const wa = whatsAppWishLink(b.phone, b.full_name, gym)
            return (
              <Row key={b.user_id} to={`/owner/members/${b.user_id}`} avatar={<Avatar name={b.full_name} />} title={b.full_name ?? 'Member'}
                line={[b.turns > 0 ? `Turns ${b.turns}` : null, wa ? null : 'No phone number'].filter(Boolean).join(' · ')}
                menu={wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" aria-label={`Send ${b.full_name ?? 'this member'} a birthday wish on WhatsApp`} className="kit-press grid size-12 shrink-0 place-items-center">
                    <WhatsappLogo size={28} weight="fill" aria-hidden="true" />
                  </a>
                ) : undefined} />
            )
          })}
        </RowGroup>
      )}
    </div>
  )
}

/** The overview in outline: what is waiting, the money slab, then the small blocks. */
function DashboardSkeleton() {
  const b = 'rounded-[var(--radius-lg)] min-h-36'
  return (
    <div role="status" aria-busy="true" aria-label="Loading the overview" className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      <Skel className={`${b} col-span-full`} />
      <Skel className={`${b} col-span-full min-h-72`} i={1} />
      {[2, 3, 4, 5].map((i) => <Skel key={i} className={b} i={i} />)}
      <Skel className={`${b} col-span-full`} i={6} />
    </div>
  )
}

export default function OwnerDashboardPage() {
  const overview = useOverview()
  // Every block fetches its own data. The page stays mounted (hidden) so they all fetch at once, and shows one
  // outline until the last has answered, so they appear together.
  const fetching = useIsFetching()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!overview.isPending && fetching === 0) setReady(true)
  }, [overview.isPending, fetching])
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 8000)
    return () => clearTimeout(t)
  }, [])

  return (
    <>
      {!ready && <><PageHead title="Overview" /><DashboardSkeleton /></>}
      <div className={ready ? '' : 'hidden'} aria-hidden={!ready}>
        <PageHead title="Overview" actions={[{ label: 'Add a member or trainer', Icon: Plus, to: '/owner/invitations?add=1' }]} />

        {overview.isError && (
          <div role="alert" className="kit-tone-ink kit-card mb-2 rounded-[var(--radius-lg)] p-4 text-base">
            Couldn’t load the overview. <button onClick={() => overview.refetch()} className="min-h-11 underline">Try again</button>
          </div>
        )}

        {/* What needs action, then the money, then everything else. A PC puts the quick tools on the first line. */}
        <div className="flex flex-col gap-[var(--tile-gap)] lg:flex-row lg:flex-wrap">
          <Attention />
          <div className="order-3 min-w-0 lg:order-1">
            <QuickTools />
          </div>
          <div className="order-2 grid w-full grid-cols-2 gap-[var(--tile-gap)] lg:order-3 lg:grid-cols-4" aria-busy={overview.isPending}>
            <RevenueHero />
            <SmallFigures />
          </div>
          <div className="order-4 grid w-full grid-cols-1 gap-[var(--tile-gap)]">
            <BusyHoursTile />
            <People />
            <div className="grid [&>*]:min-h-24!">
              <MarkrTile />
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
