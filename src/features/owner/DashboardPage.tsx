import { Barbell } from '@phosphor-icons/react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Dropdown } from '@/components/shared/Dropdown'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { StatGridSkeleton } from '@/components/shared/Skeleton'
import { formatAgo, formatINR } from '@/lib/format'
import { levelFill, LEVELS, occupancyLevel } from '@/lib/occupancy'
import { CATEGORY_LABEL, STATUS_LABEL } from '../member/complaints/api'
import { useExpectedArrivals } from '../member/api'
import { useAllComplaints, useDirectory, useMovement, useOverview, useRevenueSeries, type Grain } from './api'
import { UtilizationChart } from './UtilizationChart'

const dash = 'n/a'
const n = (v: number | null) => (v === null ? dash : String(v))
const EYEBROW = 'flex h-6 items-center text-base font-extrabold leading-none'

/** The big number of a tile. Every tile uses the same cap size (72px); a long value is measured against
 *  its tile and shrinks to fit. The zone has a fixed height and the number sits on its bottom edge. A tile reads top to bottom as:
 *  label, space, Figure, Foot (fixed height), so every tile in a row shares one baseline whatever its footer says. */
function Figure({ value, suffix }: { value: string; suffix?: ReactNode }) {
  const zone = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(60)
  useLayoutEffect(() => {
    const el = zone.current
    if (!el) return
    const measure = () => {
      const cap = 72
      const fit = el.clientWidth / (value.length * 0.62 + (suffix ? 0.9 : 0.2))
      setSize(Math.max(24, Math.min(cap, Math.floor(fit))))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [value, suffix])
  return (
    <div ref={zone} className="mt-auto flex h-[4.5rem] items-end pt-4">
      <p className="font-dot leading-none" style={{ fontSize: size }}>
        {value}
        {suffix}
      </p>
    </div>
  )
}

/** The fixed-height footer under a tile figure. Equal height in every tile keeps the figures on one line. */
function Foot({ children }: { children?: ReactNode }) {
  return <div className="mt-2 h-12">{children}</div>
}

function Stat({ to, label, value, note }: { to?: string; label: string; value: string; note?: string }) {
  const body = (
    <>
      <p className="text-sm text-muted-foreground lg:text-base">{label}</p>
      <Figure value={value} />
      <Foot>{note && <p className="text-xs text-[var(--text-faint)] lg:text-sm">{note}</p>}</Foot>
    </>
  )
  const cls = 'tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5'
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>
}

/** The live count as a level-colored tile (like the member app); plain when no capacity is set. */
function OccupancyStat({ count, capacity }: { count: number | null; capacity: number | null }) {
  if (count === null || !capacity) {
    return <Stat to="/owner/attendance" label="In the gym now" value={count === null ? dash : String(count)} note={capacity ? `Capacity ${capacity}` : 'Capacity not set'} />
  }
  const level = occupancyLevel(count, capacity)
  return (
    <Link
      to="/owner/attendance"
      aria-label={`In the gym now: ${count} of ${capacity}, ${level.label}`}
      className="tile flex flex-col rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] lg:p-5"
      style={{ backgroundColor: levelFill(level.key) }}
    >
      <p className={`${EYEBROW} opacity-90`}>In the gym now</p>
      <Figure value={String(count)} suffix={<span className="ml-1 text-sm font-bold opacity-70">/ {capacity}</span>} />
      <Foot>
        <p className="font-dot text-2xl leading-tight">{level.label}</p>
        <div className="mt-2 grid grid-cols-4 gap-1" aria-hidden="true">
          {LEVELS.map((l) => (
            <span key={l.key} className={`h-1.5 rounded-full ${l.step <= level.step ? 'bg-black' : 'bg-black/20'}`} />
          ))}
        </div>
      </Foot>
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

/** Revenue for the current day / week / month / year, chosen from the dropdown. */
function RevenueTile() {
  const [grain, setGrain] = useState<Grain>('month')
  const { data, isPending, isError } = useRevenueSeries(grain, 1)
  const row = data?.[data.length - 1]
  const repairs = row ? Number(row.repair_cost) : 0
  // Revenue after repair costs: what the gym kept in this period.
  const value = isPending || isError || !row ? dash : formatINR(Number(row.revenue) - repairs)

  return (
    <section className="tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <div className="flex h-6 items-center justify-between gap-2">
        <p className={EYEBROW}>Revenue</p>
        <Dropdown label="Revenue period" value={grain} options={[...PERIODS]} onChange={setGrain} align="right" compact />
      </div>
      <Figure value={value} />
      <Foot>
        <p className="text-xs text-[var(--text-faint)] lg:text-sm">
          {PERIOD_NOTE[grain]}{repairs > 0 ? ` · ${formatINR(Number(row?.revenue ?? 0))} collected, ${formatINR(repairs)} equipment costs` : ''}
        </p>
      </Foot>
    </section>
  )
}

function ActiveMembersTile({ value }: { value: number | null }) {
  const movement = useMovement('month', 1)
  const added = movement.data?.[0]?.new_members ?? 0
  return (
    <Link to="/owner/members" className="tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <p className={EYEBROW}>Active members</p>
      <Figure value={value === null ? dash : String(value)} />
      <Foot>
        <p className={`text-sm font-semibold ${added > 0 ? 'text-[var(--success)]' : 'text-[var(--text-faint)]'}`}>
          {added > 0 ? `▲ ${added} new this month` : 'None new this month'}
        </p>
      </Foot>
    </Link>
  )
}

function EquipmentTile({ open }: { open: number | null }) {
  return (
    <Link to="/owner/equipment" className="tile relative flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <p className={EYEBROW}>Equipment</p>
      {open !== null && open > 0 && (
        <span className="absolute right-4 top-4 grid size-6 place-items-center rounded-full bg-accent font-dot text-sm text-black" aria-label={`${open} open issues`}>!</span>
      )}
      <div className="mt-auto flex h-[4.5rem] items-end pt-4">
        <Barbell size={64} weight="regular" aria-hidden="true" />
      </div>
      <Foot>
        <p className="text-sm text-[var(--text-faint)]">{open === null ? 'Could not load' : open === 0 ? 'No open issues' : `${open} open ${open === 1 ? 'issue' : 'issues'}`}</p>
      </Foot>
    </Link>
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
      <h1 className="mb-4 text-4xl font-black">Overview</h1>

      {overview.isError && (
        <div role="alert" className="mb-4 rounded-[var(--radius-lg)] border p-4 text-sm">
          Couldn't load the overview. <button onClick={() => overview.refetch()} className="underline">Try again</button>
        </div>
      )}

      {overview.isPending ? (
        <StatGridSkeleton tiles={6} label="Loading overview" />
      ) : (
        <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
          <div className="row-start-1 [&>a]:h-full [&>div]:h-full">
            <OccupancyStat count={o?.occupancy ?? null} capacity={o?.capacity ?? null} />
          </div>
          <div className="col-span-2 row-start-2 lg:col-span-2 lg:col-start-2 lg:row-start-1 [&>section]:h-full">
            <RevenueTile />
          </div>
          <div className="col-start-2 row-start-1 lg:col-start-4 [&>a]:h-full">
            <ActiveMembersTile value={o?.activeSubs ?? null} />
          </div>

          <section className="col-span-2 row-start-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:col-span-3 lg:row-span-2 lg:row-start-2 lg:p-5">
            <h2 className={EYEBROW}>Busy hours</h2>
            <p className="mb-3 text-xs text-[var(--text-faint)] lg:text-sm">Average people in the gym at each hour, last 30 days</p>
            <UtilizationChart capacity={o?.capacity ?? null} />
          </section>

          <div className="row-start-4 lg:col-start-4 lg:row-start-2 [&>a]:h-full">
            <EquipmentTile open={o?.openIssues ?? null} />
          </div>
          <Stat to="/owner/complaints" label="Open complaints" value={n(o?.openComplaints ?? null)} />

          <div
            role="group"
            aria-label="Analyze with AI, not available yet"
            className="col-span-2 row-start-5 flex min-h-24 flex-col justify-center rounded-[var(--radius-lg)] bg-accent p-4 text-accent-foreground opacity-80 lg:col-span-4 lg:row-start-4 lg:p-5"
          >
            <p className="text-base font-extrabold">Analyze with markr. Intelligence</p>
            <p className="mt-1 text-sm">Not available yet</p>
          </div>

          <Stat to="/owner/attendance" label="Planning to come today" value={arrivals.isPending ? dash : planned === undefined ? dash : String(planned)} />
          <Stat to="/owner/members" label="Members" value={n(o?.members ?? null)} note={o ? `${n(o.trainers)} trainers` : undefined} />
          <Stat to="/owner/members" label="Memberships ending soon" value={n(o?.expiring ?? null)} note="In the next 7 days" />
          <Stat to="/owner/registrations" label="Registrations to review" value={n(o?.pendingRegs ?? null)} />
          <Stat to="/owner/payments" label="Revenue, last 30 days" value={o?.revenue == null ? dash : formatINR(o.revenue)} />
          <Stat to="/owner/plans" label="Active plans" value={n(o?.plans ?? null)} />
        </div>
      )}

      <h2 className="mb-3 mt-8 text-xl font-bold">Latest complaints</h2>
      <QueryList query={complaints} emptyTitle="No complaints yet">
        {(rows) => (
          <ListCard>
            {rows.slice(0, 5).map((c) => (
              <ListRow key={c.id}>
                <Link to={`/owner/complaints/${c.id}`} className="block">
                  <RowHead
                    title={c.title}
                    aside={<span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{STATUS_LABEL[c.status]}</span>}
                    sub={`${CATEGORY_LABEL[c.category]} · ${directory.data?.get(c.created_by)?.email ?? 'Member'} · ${formatAgo(c.created_at)}`}
                  />
                </Link>
              </ListRow>
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
