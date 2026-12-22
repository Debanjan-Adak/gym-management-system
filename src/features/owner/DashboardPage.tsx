import { ArrowDown, ArrowUp, Barbell, ClipboardText, Fingerprint, UserPlus, Wallet, Warning, WhatsappLogo } from '@phosphor-icons/react'
import { MarkrTile } from './MarkrAnalysis'
import { AddMemberButton } from '@/components/shared/AddMemberButton'
import { Spark } from '@/components/shared/TileCharts'
import { useEffect, useState } from 'react'
import { useIsFetching } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Dropdown } from '@/components/shared/Dropdown'
import { Block } from '@/components/shared/Skeleton'
import { Figure } from '@/components/shared/Figure'
import { QuickTile } from '@/components/shared/QuickTile'
import { textAction } from '@/components/shared/Field'
import { Amount, Avatar, CompactRow, ListCard, ListItem, RowTag } from '@/components/shared/ListCard'
import { StatTile, TILE, TILE_LABEL, TILE_LOADING, TILE_NOTE, TileFoot, TONE } from '@/components/shared/StatTile'
import { QueryList } from '@/components/shared/QueryState'
import { useGymProfile } from '@/features/public/api'
import { formatAgo, formatINR } from '@/lib/format'
import { levelFill, LEVELS, occupancyLevel } from '@/lib/occupancy'
import { CATEGORY_LABEL, STATUS_LABEL } from '../member/complaints/api'
import { useExpectedArrivals } from '../member/api'
import { useAllComplaints, useDirectory, useMovement, useOverview, useRevenueSeries, type Grain } from './api'
import { addDays, todayIst } from './ist'
import { usePaymentsInRange } from './finance-api'
import { attention, type AttentionKey } from './reports/attention'
import { useBirthdaysToday, useMemberClasses, useMemberCounts, useToday, whatsAppWishLink } from './dashboard-api'
import { BusyHoursTile } from './UtilizationChart'
import { btn, tagCls } from '@/components/shared/styles'

const dash = '–'
const n = (v: number | null) => (v === null ? dash : String(v))

/** The extra detail beside a tile's figure, PC only; the figure gives up the room (SIDE) so they never overlap. */
const PANEL = 'pointer-events-none absolute bottom-[4.75rem] right-4 hidden lg:block'
const SIDE = 'lg:[&_[data-fig]]:mr-[13rem]'
const SIDE_NARROW = 'lg:[&_[data-fig]]:mr-[11rem]'

const LABEL: Record<Grain, (d: Date) => string> = {
  day: (d) => String(d.getUTCDate()),
  week: (d) => String(d.getUTCDate()),
  month: (d) => d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }),
  year: (d) => `'${String(d.getUTCFullYear()).slice(2)}`,
}

/** Net per period as a small line, oldest on the left, the first and current period named underneath.
 *  Always on in the Net revenue tile on a PC. */
function MiniLine({ points, grain }: { points: { bucket: string; net: number }[]; grain: Grain }) {
  const vals = points.map((p) => p.net)
  const last = points.length - 1
  return (
    <div aria-hidden="true" className={`${PANEL} w-48`}>
      <Spark values={vals} className="h-24 w-48" />
      <div className="mt-1 flex justify-between text-sm leading-none">
        <span className="opacity-70">{LABEL[grain](new Date(`${points[0].bucket.slice(0, 10)}T00:00:00Z`))}</span>
        <span className="font-extrabold">{LABEL[grain](new Date(`${points[last].bucket.slice(0, 10)}T00:00:00Z`))}</span>
      </div>
    </div>
  )
}

/** Members split into active / expired / no plan / blocked: one bar, then the counts. Always on in the Active members tile on a PC. */
function Breakdown({ parts }: { parts: { label: string; n: number; tone: string }[] }) {
  const sum = Math.max(1, parts.reduce((a, p) => a + p.n, 0))
  return (
    <div className={`${PANEL} w-40`}>
      <div className="flex h-2.5 overflow-hidden rounded-full">
        {parts.map((p) => <span key={p.label} className={p.tone} style={{ width: `${(p.n / sum) * 100}%` }} />)}
      </div>
      <ul className="mt-2 space-y-1 text-base font-semibold">
        {parts.slice(1).map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className={`size-2 rounded-full ${p.tone}`} />
            <span className="tabular-nums">{p.n}</span>
            <span className="opacity-70">{p.label.toLowerCase()}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The live count as a level-colored tile (like the member app); plain when no capacity is set. */
function OccupancyStat({ count, capacity, loading }: { count: number | null; capacity: number | null; loading?: boolean }) {
  if (loading || count === null || !capacity) {
    return <StatTile to="/owner/attendance" label="In the gym now" value={count === null ? dash : String(count)} note={loading ? '' : capacity ? `Capacity ${capacity}` : 'Capacity not set'} loading={loading} />
  }
  const level = occupancyLevel(count, capacity)
  return (
    <Link
      to="/owner/attendance"
      aria-label={`In the gym now: ${count} of ${capacity}, ${level.label}`}
      className="tile flex flex-col rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] lg:p-4"
      style={{ backgroundColor: levelFill(level.key) }}
    >
      <div className="flex h-6 items-center justify-between gap-2">
        <p className={`${TILE_LABEL} opacity-90`}>In the gym now</p>
      </div>
      <Figure value={String(count)} unit={`/${capacity}`} />
      <TileFoot>
        <p className="font-dot text-xl leading-none lg:text-2xl">{level.label}</p>
        <div className="mt-2 grid grid-cols-4 gap-1" aria-hidden="true">
          {LEVELS.map((l) => (
            <span key={l.key} className={`h-1.5 rounded-full ${l.step <= level.step ? 'bg-black' : 'bg-black/20'}`} />
          ))}
        </div>
      </TileFoot>
    </Link>
  )
}

const PERIODS = [
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
] as const
const PERIOD_NOTE: Record<Grain, string> = { day: 'Today', week: 'This week', month: 'This month', year: 'This year' }
const PREV_NOTE: Record<Grain, string> = { day: 'yesterday', week: 'last week', month: 'last month', year: 'last year' }

/** Revenue for the current day / week / month / year, chosen from the dropdown. */
function RevenueTile() {
  const [grain, setGrain] = useState<Grain>('month')
  // The one before this period gives the comparison (PC); all six draw the line.
  const { data, isPending, isError } = useRevenueSeries(grain, 6)
  const row = data?.[data.length - 1]
  const prev = data && data.length > 1 ? data[data.length - 2] : undefined
  const repairs = row ? Number(row.repair_cost) : 0
  const netOf = (r: { revenue: number | string; repair_cost: number | string }) => Number(r.revenue) - Number(r.repair_cost)
  const change = row && prev && netOf(prev) !== 0 ? Math.round(((netOf(row) - netOf(prev)) / Math.abs(netOf(prev))) * 100) : null
  // Revenue after repair costs: what the gym kept in this period.
  const value = isPending || isError || !row ? dash : formatINR(Number(row.revenue) - repairs)

  // The whole tile opens Payments; the period dropdown sits above that link (a sibling, not nested inside it).
  // Short enough for one line on a phone: the period, and expenses when there were any.
  const note = `${PERIOD_NOTE[grain]}${repairs > 0 ? ` · ${formatINR(repairs)} expenses` : ''}`
  return (
    <section className="relative [&>.tile]:h-full">
      <Link to="/owner/payments" aria-label={`Revenue ${PERIOD_NOTE[grain].toLowerCase()}: ${value}. Open payments`} className="absolute inset-0 z-10 rounded-[var(--radius-lg)]" />
      <StatTile
        label="Net revenue" value={value} note={isPending ? '' : note} loading={isPending} className={`${TONE.refBlue} ${SIDE}`}
        extra={data && data.length > 1 ? <MiniLine grain={grain} points={data.map((r) => ({ bucket: String(r.bucket), net: netOf(r) }))} /> : undefined}
        aside={
          <div className="relative z-20 flex items-center">
            {change !== null && (
              <span className="mr-4 inline-flex items-center gap-1 whitespace-nowrap text-base font-semibold max-lg:hidden">
                {change >= 0 ? <ArrowUp size={14} weight="bold" aria-hidden="true" /> : <ArrowDown size={14} weight="bold" aria-hidden="true" />}
                {Math.abs(change)}% vs {PREV_NOTE[grain]}
              </span>
            )}
            <Dropdown label="Revenue period" value={grain} options={[...PERIODS]} onChange={setGrain} align="right" compact />
          </div>
        }
      />
    </section>
  )
}

function ActiveMembersTile({ value, loading }: { value: number | null; loading?: boolean }) {
  const movement = useMovement('month', 1)
  const added = movement.data?.[0]?.new_members ?? 0
  const counts = useMemberCounts().data
  const total = counts?.total
  return (
    <StatTile
      to="/owner/members" label="Active members" value={value === null ? dash : String(value)} loading={loading} className={`${TONE.refLilac} ${SIDE_NARROW}`}
      aside={total === undefined ? undefined : <span className="whitespace-nowrap text-base font-semibold max-lg:hidden">{total} in all</span>}
      extra={counts ? <Breakdown parts={[
        { label: 'Active', n: counts.active, tone: 'bg-current' },
        { label: 'Expired', n: counts.expired, tone: 'bg-current/55' },
        { label: 'No plan', n: counts.inactive, tone: 'bg-current/30' },
        { label: 'Blocked', n: counts.blocked, tone: 'bg-current/15' },
      ]} /> : undefined}
      note={loading ? '' : <span className="inline-flex items-center gap-1">{added > 0 ? <><ArrowUp size={14} weight="bold" aria-hidden="true" />{added} new this month</> : 'None new this month'}</span>}
    />
  )
}

function EquipmentTile({ open, loading }: { open: number | null; loading?: boolean }) {
  const broken = open !== null && open > 0
  return (
    <Link to="/owner/equipment" aria-busy={loading} className={`${TILE} ${TONE.refBrown} ${loading ? TILE_LOADING : ''} relative`}>
      <p className={TILE_LABEL}>Equipment</p>
      {broken && (
        // A plain glyph in the tile's own ink, level with the label (no badge chip).
        <Warning size={20} weight="fill" aria-label={`${open} open issues`} className="absolute right-4 top-4 lg:right-5 lg:top-5" />
      )}
      <div className="mt-auto flex h-[5.5rem] items-end pt-4 lg:h-[7rem]">
        <Barbell size={64} weight={broken ? 'fill' : 'regular'} aria-hidden="true" />
      </div>
      <TileFoot>
        <p className={`${TILE_NOTE} ${broken ? 'font-semibold' : ''}`}>{loading ? '' : open === null ? 'Could not load' : open === 0 ? 'No open issues' : `${open} open ${open === 1 ? 'issue' : 'issues'}`}</p>
      </TileFoot>
    </Link>
  )
}

// The waiting counts use the hero size (same as Figure's counts: 64px phone, 96px PC).
const BIG = 'dot-num text-[4rem] lg:text-[6rem]'

/** Today: money collected and member visits (a count only), each half opening its own page. */
function TodayTile() {
  const today = useToday()
  const t = today.data
  const collected = t ? formatINR(t.collected) : dash
  const visits = t ? String(t.visits) : dash
  // One number size for both halves: both are sized on the longer one.
  const fit = collected.length > visits.length ? collected : visits
  const half = 'flex flex-col p-4 hover:bg-foreground/5 lg:p-4'
  return (
    <section aria-label="Today" aria-busy={today.isPending} className={`${today.isPending ? TILE_LOADING : ''} tile grid grid-cols-1 divide-y overflow-hidden lg:grid-cols-2 lg:divide-x lg:divide-y-0 lg:divide-current/20 divide-current/20 rounded-[var(--radius-lg)] ${TONE.refBlue}`}>
      <Link to="/owner/payments" className={half}>
        <p className={TILE_LABEL}>Collected today</p>
        <Figure value={collected} fit={fit} loading={today.isPending} />
        <TileFoot><p className={TILE_NOTE}>{t ? `${t.payments} ${t.payments === 1 ? 'payment' : 'payments'}` : today.isError ? 'Could not load' : ''}</p></TileFoot>
      </Link>
      <Link to="/owner/attendance" className={half}>
        <p className={TILE_LABEL}>Visits today</p>
        <Figure value={visits} fit={fit} loading={today.isPending} />
        <TileFoot><p className={TILE_NOTE}>{t ? `${t.members} ${t.members === 1 ? 'member' : 'members'}` : today.isError ? 'Could not load' : ''}</p></TileFoot>
      </Link>
    </section>
  )
}

const ATTENTION_TO: Record<AttentionKey, string> = {
  registrations: '/owner/registrations',
  payments: '/owner/payments',
  plans: '#at-risk',
  complaints: '/owner/complaints',
}

/** What needs the owner, first on the page and the only loud thing on it. Nothing waiting: one quiet line. */
function Attention() {
  const overview = useOverview()
  const counts = useMemberCounts()
  // Payments still marked pending, from the last year.
  const day = todayIst()
  const payments = usePaymentsInRange({ from: addDays(day, -365), to: day })
  if (overview.isPending || counts.isPending || payments.isPending) {
    return <div role="status" aria-busy="true" aria-label="Loading what needs you" className="skeleton mb-4 h-32 rounded-[var(--radius-lg)]" />
  }
  const c = counts.data
  const { items, unknown } = attention({
    registrations: overview.data?.pendingRegs,
    payments: payments.data?.filter((p) => p.status === 'PENDING').length,
    plans: c ? c.ends_0_3 + c.ends_4_7 : undefined,
    complaints: overview.data?.openComplaints,
  })
  const retry = () => { overview.refetch(); counts.refetch(); payments.refetch() }
  return (
    <section aria-label="Needs your attention" className="mb-4">
      {items.length > 0 && (
        <ul className="flex flex-wrap gap-[var(--tile-gap)]">
          {items.map((i) => {
            const body = (
              <>
                <span className={BIG}>{i.count}</span>
                <span className="mt-2 text-base font-extrabold leading-tight">{i.label}</span>
              </>
            )
            const cls = 'flex h-full flex-col justify-end rounded-[var(--radius-lg)] bg-accent p-4 text-accent-foreground hover:brightness-105 active:brightness-95'
            const to = ATTENTION_TO[i.key]
            return (
              <li key={i.key} className="min-w-0 flex-1 basis-32">
                {to.startsWith('#') ? <a href={to} className={cls}>{body}</a> : <Link to={to} className={cls}>{body}</Link>}
              </li>
            )
          })}
        </ul>
      )}
      {unknown.length > 0 ? (
        <p role="alert" className={`text-base text-muted-foreground ${items.length ? 'mt-2' : ''}`}>
          Couldn't check everything waiting. <button onClick={retry} className="underline">Try again</button>
        </p>
      ) : items.length === 0 && <p className="text-base text-muted-foreground">Nothing is waiting for you.</p>}
    </section>
  )
}

/** Members with a birthday today, each with a WhatsApp chat that has the wish already written. */
function BirthdaysTile() {
  const birthdays = useBirthdaysToday()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const rows = birthdays.data ?? []
  return (
    <section aria-labelledby="birthdays" aria-busy={birthdays.isPending} className={`tile col-span-2 flex flex-col p-4 lg:col-span-4 rounded-[var(--radius-lg)] ${TONE.refLilac} ${birthdays.isPending ? TILE_LOADING : ''}`}>
      <h2 id="birthdays" className={TILE_LABEL}>Birthdays today</h2>
      {birthdays.isError ? (
        <p className="mt-auto text-sm text-muted-foreground">Could not load</p>
      ) : birthdays.isPending ? null : rows.length === 0 ? (
        <p className="mt-auto text-sm text-[var(--text-faint)]">No birthdays today</p>
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-dashed">
          {rows.map((b) => {
            const wa = whatsAppWishLink(b.phone, b.full_name, gym)
            return (
              <li key={b.user_id} className="flex items-center justify-between gap-3 py-2">
                <Link to={`/owner/members/${b.user_id}`} className="min-w-0 hover:underline">
                  <span className="block truncate font-semibold">{b.full_name ?? 'Member'}</span>
                  {b.turns > 0 && <span className="text-xs opacity-80">Turns {b.turns}</span>}
                </Link>
                {wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className={btn('secondary', 'lg', 'shrink-0')}>
                    <WhatsappLogo size={20} weight="fill" aria-hidden="true" />
                    Wish
                  </a>
                ) : (
                  <span className="shrink-0 text-xs opacity-80">No phone number</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** The jobs the owner opens most, as small tiles above the Overview's other numbers. */
function QuickTools() {
  return (
    <section aria-label="Quick tools" className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      <QuickTile to="/owner/invitations?add=1" label="Add member" icon={UserPlus} tone={TONE.refOrange} />
      <QuickTile to="/owner/registrations" label="Registrations" icon={ClipboardText} tone={TONE.refLilac} />
      <QuickTile to="/owner/attendance" label="Attendance" icon={Fingerprint} tone={TONE.refPink} />
      <QuickTile to="/owner/payments" label="Payments" icon={Wallet} tone={TONE.refYellow} />
    </section>
  )
}

/** Active members whose plan ends within a week, soonest first. Each row opens the member. */
function MembersAtRisk() {
  const classes = useMemberClasses()
  const risky = (classes.data ?? []).filter((m) => m.member_class === 'ACTIVE' && m.days_left >= 0 && m.days_left <= 7).sort((a, b) => a.days_left - b.days_left)
  // Nobody at risk: the block at the top of the page already says nothing is waiting.
  if (classes.data && risky.length === 0) return null
  return (
    <div id="at-risk" className="mt-8">
      <QueryList query={classes} emptyTitle="No members at risk">
        {() => (
          <ListCard
            title="Members at risk"
            actions={<Link to="/owner/members?show=ends-0-3" className={textAction}>View all</Link>}
            pageSize={5}
          >
            {risky.map((m) => (
              <CompactRow
                key={m.user_id}
                to={`/owner/members/${m.user_id}`}
                avatar={<Avatar name={m.full_name} />}
                title={m.full_name || 'Member'}
                phone={m.phone || null}
                tag={<RowTag tone={m.days_left <= 3 ? 'bad' : 'warn'}>Expiring soon</RowTag>}
                meta={`${m.plan_name} · ends ${new Date(`${m.end_date}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}`}
                value={<Amount value={String(m.days_left)} suffix={m.days_left === 1 ? 'day' : 'days'} />}
              />
            ))}
          </ListCard>
        )}
      </QueryList>
    </div>
  )
}

/** The overview in outline: what is waiting, the money, then the other tiles, every tile one flat block. */
function DashboardSkeleton() {
  const b = 'rounded-[var(--radius-lg)] min-h-32 lg:min-h-40'
  return (
    <div role="status" aria-busy="true" aria-label="Loading the overview" className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      <Block className={`${b} col-span-2 lg:col-span-4`} />
      <Block className={`${b} col-span-2 lg:col-span-4`} i={1} />
      <Block className={`${b} col-span-2 lg:col-span-4`} i={2} />
      <Block className={b} i={3} />
      <Block className={`${b} lg:col-span-2`} i={4} />
      <Block className={b} i={5} />
      <Block className={`${b} col-span-2 min-h-64 lg:col-span-3`} i={6} />
      <Block className={`${b} col-span-2 lg:col-span-1`} i={7} />
    </div>
  )
}

export default function OwnerDashboardPage() {
  const overview = useOverview()
  const counts = useMemberCounts()
  const complaints = useAllComplaints()
  const directory = useDirectory()
  const arrivals = useExpectedArrivals()
  const planned = arrivals.data?.reduce((sum, r) => sum + r.planned_count, 0)
  const o = overview.data
  // Every tile fetches its own data. The page stays mounted (hidden) so they all fetch at once, and shows one
  // outline until the last has answered, so the tiles appear together.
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
      {!ready && <><h1 className="mb-4 text-4xl font-black">Overview</h1><DashboardSkeleton /></>}
      <div className={ready ? '' : 'hidden'} aria-hidden={!ready}>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Overview</h1>
        <AddMemberButton to="/owner/invitations?add=1" label="Add a member or trainer" />
      </div>

      {overview.isError && (
        <div role="alert" className="mb-4 rounded-[var(--radius-lg)] border p-4 text-sm">
          Couldn't load the overview. <button onClick={() => overview.refetch()} className="underline">Try again</button>
        </div>
      )}

      {/* What needs action, then the money, then everything else. */}
      <Attention />

      <div className="mb-4 flex flex-col gap-[var(--tile-gap)]">
        <div className="[&>section]:h-full">
          <RevenueTile />
        </div>
        <TodayTile />
      </div>

      <QuickTools />

      {/* The real grid renders at once; each tile shows its own skeleton until its data arrives, so nothing jumps. */}
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4" aria-busy={overview.isPending}>
        <div className="[&>a]:h-full [&>div]:h-full">
          <OccupancyStat count={o?.occupancy ?? null} capacity={o?.capacity ?? null} loading={overview.isPending} />
        </div>
        <div className="lg:col-span-2 [&>a]:h-full">
          <ActiveMembersTile value={o?.activeSubs ?? null} loading={overview.isPending} />
        </div>

        <BusyHoursTile className="col-span-2 lg:col-span-3 lg:col-start-1 lg:row-span-2 lg:row-start-2" />

        <div className="lg:col-start-4 lg:row-start-1 [&>a]:h-full">
          <EquipmentTile open={o?.openIssues ?? null} loading={overview.isPending} />
        </div>
        <StatTile to="/owner/attendance" label="Coming today" value={planned === undefined ? dash : String(planned)} loading={arrivals.isPending} className={`lg:col-start-4 lg:row-start-2 ${TONE.refYellow}`} />
        {/* Plans ending within 7 days are at the top of the page; this is the week after. */}
        <StatTile to="/owner/members?show=ends-8-15" label="Ending in 8–15 days" value={n(counts.data?.ends_8_15 ?? null)} loading={counts.isPending} className={`col-span-2 lg:col-span-1 lg:col-start-4 lg:row-start-3 ${TONE.refPink}`} />
        <BirthdaysTile />

        <MarkrTile />
      </div>

      <MembersAtRisk />

      <h2 className="mb-3 mt-8 text-lg font-extrabold">Latest complaints</h2>
      <QueryList query={complaints} emptyTitle="No complaints yet">
        {(rows) => (
          <ListCard>
            {rows.slice(0, 5).map((c) => {
              const who = directory.data?.get(c.created_by)
              const name = who?.full_name ?? who?.email ?? 'Member'
              return (
                <ListItem
                  key={c.id}
                  to={`/owner/complaints/${c.id}`}
                  avatar={<Avatar name={name} />}
                  who={name}
                  action="sent a complaint:"
                  target={c.title}
                  aside={<span className={tagCls('neutral')}>{STATUS_LABEL[c.status]}</span>}
                  date={CATEGORY_LABEL[c.category]}
                  ago={formatAgo(c.created_at)}
                />
              )
            })}
          </ListCard>
        )}
      </QueryList>
      </div>
    </>
  )
}
