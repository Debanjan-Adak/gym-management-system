import { Barbell, WhatsappLogo } from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Dropdown } from '@/components/shared/Dropdown'
import { DotUnits, Figure } from '@/components/shared/Figure'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { StatGridSkeleton } from '@/components/shared/Skeleton'
import { UnderConstruction } from '@/components/shared/UnderConstruction'
import { useGymProfile } from '@/features/public/api'
import { formatAgo, formatINR } from '@/lib/format'
import { levelFill, LEVELS, occupancyLevel } from '@/lib/occupancy'
import { CATEGORY_LABEL, STATUS_LABEL } from '../member/complaints/api'
import { useExpectedArrivals } from '../member/api'
import { useAllComplaints, useDirectory, useGymAvgVisit, useMovement, useOverview, useRevenueSeries, type Grain } from './api'
import { useBirthdaysToday, useMemberCounts, useToday, whatsAppWishLink } from './dashboard-api'
import { formatMinutes } from './ist'
import { UtilizationChart } from './UtilizationChart'

const dash = '–'
const n = (v: number | null) => (v === null ? dash : String(v))
const EYEBROW = 'flex h-6 items-center text-sm font-extrabold leading-none lg:text-base'

/** The fixed-height footer under a tile figure. Equal height in every tile keeps the figures on one line. */
function Foot({ children }: { children?: ReactNode }) {
  // The first line of every footer sits on one 24px row with its capitals centred, so "Quiet" (dot font)
  // and "1 new this month" (body type) line up across a row of tiles.
  return <div className="mt-2 h-12 [&>p:first-child]:flex [&>p:first-child]:h-6 [&>p:first-child]:items-center [&>p:first-child]:leading-none">{children}</div>
}

function Stat({ to, label, value, note }: { to?: string; label: string; value: string; note?: string }) {
  const body = (
    <>
      <p className={EYEBROW}>{label}</p>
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
      <Figure value={String(count)} suffix={<span className="ml-2 text-sm font-bold opacity-70">/ {capacity}</span>} />
      <Foot>
        <p className="font-dot text-2xl">{level.label}</p>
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

  // The whole tile opens Payments; the period dropdown sits above that link (a sibling, not nested inside it).
  return (
    <section className="tile relative flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <Link to="/owner/payments" aria-label={`Revenue ${PERIOD_NOTE[grain].toLowerCase()}: ${value}. Open payments`} className="absolute inset-0 rounded-[var(--radius-lg)]" />
      <div className="flex h-6 items-center justify-between gap-2">
        <p className={EYEBROW}>Net revenue</p>
        <div className="relative z-10">
          <Dropdown label="Revenue period" value={grain} options={[...PERIODS]} onChange={setGrain} align="right" compact />
        </div>
      </div>
      <Figure value={value} />
      <Foot>
        <p className="text-xs text-[var(--text-faint)] lg:text-sm">
          {PERIOD_NOTE[grain]}{repairs > 0 ? ` · ${formatINR(Number(row?.revenue ?? 0))} collected, ${formatINR(repairs)} expenses` : ''}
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
        <p className={`text-xs font-semibold lg:text-sm ${added > 0 ? 'text-[var(--success)]' : 'text-[var(--text-faint)]'}`}>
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
      <div className="mt-auto flex h-[5.5rem] items-end pt-4 lg:h-[7rem]">
        <Barbell size={64} weight="regular" aria-hidden="true" />
      </div>
      <Foot>
        <p className="text-sm text-[var(--text-faint)]">{open === null ? 'Could not load' : open === 0 ? 'No open issues' : `${open} open ${open === 1 ? 'issue' : 'issues'}`}</p>
      </Foot>
    </Link>
  )
}

const CARD = 'rounded-[var(--radius-lg)] border bg-card'
const BIG = 'dot-num text-4xl lg:text-5xl'

/** Today: member visits (a count only) and money collected, each half opening its own page. */
function TodayTile() {
  const today = useToday()
  const t = today.data
  const half = 'flex flex-col p-4 hover:bg-foreground/5 lg:p-5'
  return (
    <section aria-label="Today" className={`tile col-span-2 grid grid-cols-1 divide-y overflow-hidden lg:grid-cols-2 lg:divide-x lg:divide-y-0 ${CARD}`}>
      <Link to="/owner/attendance" className={half}>
        <p className={EYEBROW}>Visits today</p>
        <Figure value={t ? String(t.visits) : dash} />
        <Foot><p className="text-xs text-[var(--text-faint)] lg:text-sm">{t ? `${t.members} ${t.members === 1 ? 'member' : 'members'}` : today.isError ? 'Could not load' : ''}</p></Foot>
      </Link>
      <Link to="/owner/payments" className={half}>
        <p className={EYEBROW}>Collected today</p>
        <Figure value={t ? formatINR(t.collected) : dash} />
        <Foot><p className="text-xs text-[var(--text-faint)] lg:text-sm">{t ? `${t.payments} ${t.payments === 1 ? 'payment' : 'payments'}` : today.isError ? 'Could not load' : ''}</p></Foot>
      </Link>
    </section>
  )
}

function AvgVisitTile() {
  const avg = useGymAvgVisit(30)
  const a = avg.data
  return (
    <Link to="/owner/members" className={`tile flex flex-col p-4 lg:p-5 ${CARD}`}>
      <p className={EYEBROW}>Average visit</p>
      <div className="mt-auto flex h-[5.5rem] items-end pt-4 lg:h-[7rem]">
        <p className={BIG}>{a?.avg_minutes == null ? dash : <DotUnits text={formatMinutes(Number(a.avg_minutes))} />}</p>
      </div>
      <Foot><p className="text-xs text-[var(--text-faint)] lg:text-sm">Last 30 days{a?.visits_per_day != null ? ` · ${a.visits_per_day} visits a day` : ''}</p></Foot>
    </Link>
  )
}

/** A number with a label under it, as a link. Used inside the wide tiles that hold several. */
function Part({ to, value, label, hot }: { to: string; value: number | null | undefined; label: string; hot?: boolean }) {
  return (
    <Link to={to} className="flex flex-col justify-end rounded-[var(--radius-md)] p-2 hover:bg-foreground/10">
      <span className={`${BIG} ${hot && value ? 'text-accent' : ''}`}>{value ?? dash}</span>
      <span className="mt-2 text-xs text-muted-foreground lg:text-sm">{label}</span>
    </Link>
  )
}

/** Active plans ending soon, by days left. Each count opens the list of those members. */
function EndingTile() {
  const c = useMemberCounts().data
  return (
    <section aria-labelledby="ending" className={`tile col-span-2 flex flex-col p-4 lg:p-5 ${CARD}`}>
      <h2 id="ending" className={EYEBROW}>Plans ending</h2>
      <div className="mt-auto grid grid-cols-3 gap-1 pt-4">
        <Part to="/owner/members/list?show=ends-0-3" value={c?.ends_0_3} label="0–3 days" hot />
        <Part to="/owner/members/list?show=ends-4-7" value={c?.ends_4_7} label="4–7 days" />
        <Part to="/owner/members/list?show=ends-8-15" value={c?.ends_8_15} label="8–15 days" />
      </div>
    </section>
  )
}

function MemberStatsTile() {
  const c = useMemberCounts().data
  return (
    <section aria-labelledby="member-stats" className={`tile col-span-2 flex flex-col p-4 lg:p-5 ${CARD}`}>
      <h2 id="member-stats" className={EYEBROW}>Members</h2>
      <div className="mt-auto grid grid-cols-3 gap-1 pt-4">
        <Part to="/owner/members/list?show=all" value={c?.total} label="Total" />
        <Part to="/owner/members/list?show=expired" value={c?.expired} label="Expired" />
        <Part to="/owner/members/list?show=blocked" value={c?.blocked} label="Blocked" />
      </div>
      {!!c?.inactive && (
        <Link to="/owner/members/list?show=inactive" className="mt-1 w-fit px-2 text-xs text-[var(--text-faint)] underline-offset-2 hover:underline lg:text-sm">
          {c.inactive} never joined a plan
        </Link>
      )}
    </section>
  )
}

/** Members with a birthday today, each with a WhatsApp chat that has the wish already written. */
function BirthdaysTile() {
  const birthdays = useBirthdaysToday()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const rows = birthdays.data ?? []
  return (
    <section aria-labelledby="birthdays" className={`tile col-span-2 flex flex-col p-4 lg:p-5 ${CARD}`}>
      <h2 id="birthdays" className={EYEBROW}>Birthdays today</h2>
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

          <section className="relative col-span-2 row-start-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:col-span-3 lg:row-span-2 lg:row-start-2 lg:p-5">
            <Link to="/owner/attendance" aria-label="Busy hours. Open attendance" className="absolute inset-0 z-10 rounded-[var(--radius-lg)]" />
            <h2 className={EYEBROW}>Busy hours</h2>
            <p className="mb-3 text-xs text-[var(--text-faint)] lg:text-sm">Average people in the gym at each hour, last 30 days</p>
            <UtilizationChart capacity={o?.capacity ?? null} />
          </section>

          <div className="row-start-4 lg:col-start-4 lg:row-start-2 [&>a]:h-full">
            <EquipmentTile open={o?.openIssues ?? null} />
          </div>
          <Stat to="/owner/complaints" label="Open complaints" value={n(o?.openComplaints ?? null)} />

          <TodayTile />
          <AvgVisitTile />
          <Stat to="/owner/attendance" label="Planning to come today" value={arrivals.isPending ? dash : planned === undefined ? dash : String(planned)} />
          <EndingTile />
          <MemberStatsTile />
          <BirthdaysTile />
          <Stat to="/owner/registrations" label="Registrations to review" value={n(o?.pendingRegs ?? null)} />
          <Stat to="/owner/plans" label="Active plans" value={n(o?.plans ?? null)} />

          <div
            role="group"
            aria-label="Analyze with AI, under construction"
            className="col-span-2 flex min-h-24 flex-col items-start justify-center gap-2 rounded-[var(--radius-lg)] border bg-card p-4 lg:col-span-3 lg:p-5"
          >
            <p className="text-base font-extrabold">Analyze with markr. Intelligence</p>
            <UnderConstruction />
          </div>
        </div>
      )}

      <h2 className="mb-3 mt-8 text-xl font-bold">Latest complaints</h2>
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
