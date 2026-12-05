import { ArrowDown, ArrowUp, Barbell, Plus, WhatsappLogo } from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Dropdown } from '@/components/shared/Dropdown'
import { Block } from '@/components/shared/Skeleton'
import { Figure } from '@/components/shared/Figure'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { StatTile, TILE, TILE_LABEL, TILE_LOADING, TILE_NOTE, TileFoot, TONE } from '@/components/shared/StatTile'
import { QueryList } from '@/components/shared/QueryState'
import { UnderConstruction } from '@/components/shared/UnderConstruction'
import { useGymProfile } from '@/features/public/api'
import { formatAgo, formatINR } from '@/lib/format'
import { levelFill, LEVELS, occupancyLevel } from '@/lib/occupancy'
import { CATEGORY_LABEL, STATUS_LABEL } from '../member/complaints/api'
import { useExpectedArrivals } from '../member/api'
import { useAllComplaints, useDirectory, useMovement, useOverview, useRevenueSeries, type Grain } from './api'
import { useBirthdaysToday, useMemberCounts, useToday, whatsAppWishLink } from './dashboard-api'
import { UtilizationChart } from './UtilizationChart'

const dash = '–'
const n = (v: number | null) => (v === null ? dash : String(v))

/** The extra line a tile shows while it is widened under the pointer (see lib/hover-grid.ts and .tile-more). */
function More({ children }: { children: ReactNode }) {
  return <span className="tile-more whitespace-nowrap text-[0.875rem] font-semibold"><span>{children}</span></span>
}

const LABEL: Record<Grain, (d: Date) => string> = {
  day: (d) => String(d.getUTCDate()),
  week: (d) => String(d.getUTCDate()),
  month: (d) => d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' }),
  year: (d) => `'${String(d.getUTCFullYear()).slice(2)}`,
}

/** Net per period as a small line, oldest on the left, each period named underneath and the current one marked.
 *  Shown in the widened Net revenue tile. */
function MiniLine({ points, grain }: { points: { bucket: string; net: number }[]; grain: Grain }) {
  const vals = points.map((p) => p.net)
  // Scaled to the data's own range (not from zero), so a 5% month-to-month change is visible in a small line.
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const pad = (max - min) * 0.15 || Math.abs(max) * 0.1 || 1
  const lo = min - pad
  const hi = max + pad
  const x = (i: number) => (points.length === 1 ? 50 : (i / (points.length - 1)) * 100)
  const y = (v: number) => 38 - ((v - lo) / (hi - lo)) * 36
  const line = points.map((p, i) => `${x(i)},${y(p.net)}`).join(' ')
  const last = points.length - 1
  return (
    <div aria-hidden="true" className="tile-panel right-4 top-11 w-60 lg:right-5 lg:top-12">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-7 w-full overflow-visible">
        <polyline points={line} fill="none" stroke="currentColor" strokeOpacity={0.45} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        <circle cx={x(last)} cy={y(points[last].net)} r={3.5} fill="currentColor" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1.5 grid text-center text-xs leading-none" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
        {points.map((p, i) => (
          <span key={p.bucket} className={`truncate ${i === last ? 'font-extrabold' : 'opacity-70'}`}>{LABEL[grain](new Date(`${p.bucket.slice(0, 10)}T00:00:00Z`))}</span>
        ))}
      </div>
    </div>
  )
}

/** Members split into active / expired / no plan / blocked: one bar, then the counts. Shown in the widened Active members tile. */
function Breakdown({ parts }: { parts: { label: string; n: number; tone: string }[] }) {
  const sum = Math.max(1, parts.reduce((a, p) => a + p.n, 0))
  return (
    <div aria-hidden="true" className="tile-panel bottom-[4.75rem] right-4 w-28 lg:right-5">
      <div className="flex h-2.5 overflow-hidden rounded-full">
        {parts.map((p) => <span key={p.label} className={p.tone} style={{ width: `${(p.n / sum) * 100}%` }} />)}
      </div>
      <ul className="mt-2 space-y-0.5 text-xs font-semibold">
        {parts.slice(1).map((p) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${p.tone}`} />
            <span className="tabular-nums">{p.n}</span>
            <span className="opacity-70">{p.label.toLowerCase()}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The live count as a level-colored tile (like the member app); plain when no capacity is set.
 *  Widened under the pointer, it also says how many said they are coming today. */
function OccupancyStat({ count, capacity, loading, planned }: { count: number | null; capacity: number | null; loading?: boolean; planned?: number }) {
  const coming = planned === undefined ? null : <More>{planned} coming today</More>
  if (loading || count === null || !capacity) {
    return <StatTile to="/owner/attendance" label="In the gym now" value={count === null ? dash : String(count)} note={loading ? '' : capacity ? `Capacity ${capacity}` : 'Capacity not set'} loading={loading} aside={coming} />
  }
  const level = occupancyLevel(count, capacity)
  return (
    <Link
      to="/owner/attendance"
      aria-label={`In the gym now: ${count} of ${capacity}, ${level.label}`}
      className="tile flex flex-col rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] lg:p-5"
      style={{ backgroundColor: levelFill(level.key) }}
    >
      <div className="flex h-6 items-center justify-between gap-2">
        <p className={`${TILE_LABEL} opacity-90`}>In the gym now</p>
        {coming}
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
  // Two periods: this one for the figure, the one before for the comparison shown when the tile is widened.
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
      <Link to="/owner/payments" aria-label={`Revenue ${PERIOD_NOTE[grain].toLowerCase()}: ${value}. Open payments`} className="absolute inset-0 rounded-[var(--radius-lg)]" />
      <StatTile
        label="Net revenue" value={value} note={isPending ? '' : note} loading={isPending} className={TONE.accent}
        extra={data && data.length > 1 ? <MiniLine grain={grain} points={data.map((r) => ({ bucket: String(r.bucket), net: netOf(r) }))} /> : undefined}
        aside={
          <div className="relative z-10 flex items-center">
            {change !== null && (
              <More>
                <span className="mr-4 inline-flex items-center gap-1">
                  {change >= 0 ? <ArrowUp size={14} weight="bold" aria-hidden="true" /> : <ArrowDown size={14} weight="bold" aria-hidden="true" />}
                  {Math.abs(change)}% vs {PREV_NOTE[grain]}
                </span>
              </More>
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
      to="/owner/members" label="Active members" value={value === null ? dash : String(value)} loading={loading} className={TONE.paper}
      aside={total === undefined ? undefined : <More>{total} in all</More>}
      extra={counts ? <Breakdown parts={[
        { label: 'Active', n: counts.active, tone: 'bg-current' },
        { label: 'Expired', n: counts.expired, tone: 'bg-current/55' },
        { label: 'No plan', n: counts.inactive, tone: 'bg-current/30' },
        { label: 'Blocked', n: counts.blocked, tone: 'bg-current/15' },
      ]} /> : undefined}
      note={loading ? '' : <span className="inline-flex items-center gap-1 font-semibold">{added > 0 ? <><ArrowUp size={14} weight="bold" aria-hidden="true" />{added} new this month</> : 'None new this month'}</span>}
    />
  )
}

function EquipmentTile({ open, loading }: { open: number | null; loading?: boolean }) {
  const broken = open !== null && open > 0
  return (
    <Link to="/owner/equipment" aria-busy={loading} className={`${TILE} ${TONE.yellow} ${loading ? TILE_LOADING : ''} relative`}>
      <p className={TILE_LABEL}>Equipment</p>
      {broken && (
        <span className="absolute right-4 top-4 grid size-6 place-items-center rounded-full bg-black text-sm font-bold text-white" aria-label={`${open} open issues`}>!</span>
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

const CARD = 'rounded-[var(--radius-lg)] border bg-card'
// Counts inside multi-number tiles use the hero size (same as Figure's counts: 64px phone, 96px PC).
const BIG = 'dot-num text-[4rem] lg:text-[6rem]'

/** Today: member visits (a count only) and money collected, each half opening its own page. */
function TodayTile() {
  const today = useToday()
  const t = today.data
  const half = 'flex flex-col p-4 hover:bg-foreground/5 lg:p-5'
  return (
    <section aria-label="Today" aria-busy={today.isPending} className={`${today.isPending ? TILE_LOADING : ''} tile col-span-2 grid grid-cols-1 divide-y overflow-hidden lg:grid-cols-2 lg:divide-x lg:divide-y-0 ${CARD}`}>
      <Link to="/owner/attendance" className={half}>
        <p className={TILE_LABEL}>Visits today</p>
        <Figure value={t ? String(t.visits) : dash} loading={today.isPending} />
        <TileFoot><p className={TILE_NOTE}>{t ? `${t.members} ${t.members === 1 ? 'member' : 'members'}` : today.isError ? 'Could not load' : ''}</p></TileFoot>
      </Link>
      <Link to="/owner/payments" className={half}>
        <p className={TILE_LABEL}>Collected today</p>
        <Figure value={t ? formatINR(t.collected) : dash} loading={today.isPending} />
        <TileFoot><p className={TILE_NOTE}>{t ? `${t.payments} ${t.payments === 1 ? 'payment' : 'payments'}` : today.isError ? 'Could not load' : ''}</p></TileFoot>
      </Link>
    </section>
  )
}

/** A number with a label under it, as a link. Used inside the wide tiles that hold several. */
function Part({ to, value, label, hot, loading }: { to: string; value: number | null | undefined; label: string; hot?: boolean; loading?: boolean }) {
  return (
    <Link to={to} className="flex flex-col justify-end rounded-[var(--radius-md)] p-2 hover:bg-foreground/10">
      {loading ? <Block className="h-12 w-16 rounded-[var(--radius-md)] lg:h-16 lg:w-20" /> : <span className={`${BIG} ${hot && value ? 'text-accent' : ''}`}>{value ?? <span className="missing">–</span>}</span>}
      <span className="mt-2 text-xs text-muted-foreground lg:text-sm">{label}</span>
    </Link>
  )
}

/** Active plans ending soon, by days left. Each count opens the list of those members. */
function EndingTile() {
  const counts = useMemberCounts()
  const c = counts.data
  return (
    <section aria-labelledby="ending" aria-busy={counts.isPending} className={`tile col-span-2 flex flex-col p-4 lg:p-5 ${CARD} ${counts.isPending ? TILE_LOADING : ''}`}>
      <h2 id="ending" className={TILE_LABEL}>Plans ending</h2>
      <div className="mt-auto grid grid-cols-3 gap-1 pt-4">
        <Part to="/owner/members/list?show=ends-0-3" value={c?.ends_0_3} label="0–3 days" hot loading={counts.isPending} />
        <Part to="/owner/members/list?show=ends-4-7" value={c?.ends_4_7} label="4–7 days" loading={counts.isPending} />
        <Part to="/owner/members/list?show=ends-8-15" value={c?.ends_8_15} label="8–15 days" loading={counts.isPending} />
      </div>
    </section>
  )
}

/** Members with a birthday today, each with a WhatsApp chat that has the wish already written. */
function BirthdaysTile() {
  const birthdays = useBirthdaysToday()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const rows = birthdays.data ?? []
  return (
    <section aria-labelledby="birthdays" aria-busy={birthdays.isPending} className={`tile col-span-2 flex flex-col p-4 lg:p-5 ${CARD} ${birthdays.isPending ? TILE_LOADING : ''}`}>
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
                  {b.turns > 0 && <span className="text-xs text-muted-foreground">Turns {b.turns}</span>}
                </Link>
                {wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className="flex h-[var(--tap)] shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10">
                    <WhatsappLogo size={20} weight="fill" aria-hidden="true" />
                    Wish
                  </a>
                ) : (
                  <span className="shrink-0 text-xs text-[var(--text-faint)]">No phone number</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export default function OwnerDashboardPage() {
  const overview = useOverview()
  const complaints = useAllComplaints()
  const directory = useDirectory()
  const arrivals = useExpectedArrivals()
  const planned = arrivals.data?.reduce((sum, r) => sum + r.planned_count, 0)
  const o = overview.data

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Overview</h1>
        <Link to="/owner/invitations?add=1" aria-label="Add a member or trainer" title="Add a member or trainer" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
      </div>

      {overview.isError && (
        <div role="alert" className="mb-4 rounded-[var(--radius-lg)] border p-4 text-sm">
          Couldn't load the overview. <button onClick={() => overview.refetch()} className="underline">Try again</button>
        </div>
      )}

      {/* The real grid renders at once; each tile shows its own skeleton until its data arrives, so nothing jumps. */}
      {(
        <div className="tile-grid grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4" aria-busy={overview.isPending}>
          <div className="row-start-1 [&>a]:h-full [&>div]:h-full">
            <OccupancyStat count={o?.occupancy ?? null} capacity={o?.capacity ?? null} loading={overview.isPending} planned={planned} />
          </div>
          <div className="col-span-2 row-start-2 lg:col-span-2 lg:col-start-2 lg:row-start-1 [&>section]:h-full">
            <RevenueTile />
          </div>
          <div className="col-start-2 row-start-1 lg:col-start-4 [&>a]:h-full">
            <ActiveMembersTile value={o?.activeSubs ?? null} loading={overview.isPending} />
          </div>

          <section data-still className="relative col-span-2 row-start-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:col-span-3 lg:row-span-2 lg:row-start-2 lg:p-5">
            <Link to="/owner/attendance" aria-label="Busy hours. Open attendance" className="absolute inset-0 z-10 rounded-[var(--radius-lg)]" />
            <h2 className={`${TILE_LABEL} mb-3`}>Busy hours</h2>
            <UtilizationChart />
          </section>

          <div className="row-start-4 lg:col-start-4 lg:row-start-2 [&>a]:h-full">
            <EquipmentTile open={o?.openIssues ?? null} loading={overview.isPending} />
          </div>
          <StatTile to="/owner/complaints" label="Open complaints" value={n(o?.openComplaints ?? null)} loading={overview.isPending} className={o?.openComplaints ? TONE.red : ''} />

          <TodayTile />
          <StatTile to="/owner/attendance" label="Coming today" value={planned === undefined ? dash : String(planned)} loading={arrivals.isPending} className={TONE.success} />
          {/* Half tiles pair up: Registrations sits beside Coming today now that Average visit moved to Members. */}
          <StatTile to="/owner/registrations" label="Registrations to review" value={n(o?.pendingRegs ?? null)} loading={overview.isPending} className={o?.pendingRegs ? TONE.accent : ''} />
          <EndingTile />
          <BirthdaysTile />

          <div
            role="group"
            aria-label="Analyze with AI, under construction"
            className="col-span-2 flex min-h-24 flex-col items-start justify-center gap-2 rounded-[var(--radius-lg)] border bg-card p-4 lg:col-span-4 lg:p-5"
          >
            <p className="text-base font-extrabold">Analyze with markr. Intelligence</p>
            <UnderConstruction />
          </div>
        </div>
      )}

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
                  aside={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{STATUS_LABEL[c.status]}</span>}
                  date={CATEGORY_LABEL[c.category]}
                  ago={formatAgo(c.created_at)}
                />
              )
            })}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
