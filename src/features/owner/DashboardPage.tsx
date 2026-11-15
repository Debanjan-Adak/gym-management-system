import { Link } from 'react-router'
import { QueryList } from '@/components/shared/QueryState'
import { StatGridSkeleton } from '@/components/shared/Skeleton'
import { formatDate, formatINR } from '@/lib/format'
import { CATEGORY_LABEL, STATUS_LABEL } from '../member/complaints/api'
import { levelFill, LEVELS, occupancyLevel } from '@/lib/occupancy'
import { useExpectedArrivals } from '../member/api'
import { useAllComplaints, useDirectory, useOverview } from './api'

const dash = 'n/a'
const n = (v: number | null) => (v === null ? dash : String(v))

function Stat({ to, label, value, note }: { to?: string; label: string; value: string; note?: string }) {
  const body = (
    <>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className={`mt-auto pt-3 font-dot leading-none ${value.length > 5 ? 'text-2xl lg:text-4xl' : 'text-4xl lg:text-6xl'}`}>{value}</p>
      {note ? <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">{note}</p> : <span className="mt-2 block h-4" aria-hidden="true" />}
    </>
  )
  const cls = 'tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5'
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>
}


/** The live count as a level-colored tile (like the member app); plain when no capacity is set. */
function OccupancyStat({ count, capacity, pending }: { count: number | null; capacity: number | null; pending: boolean }) {
  if (pending || count === null || !capacity) {
    return (
      <Stat
        to="/owner/attendance"
        label="In the gym now"
        value={pending || count === null ? dash : String(count)}
        note={capacity ? `Capacity ${capacity}` : 'Capacity not set'}
      />
    )
  }
  const level = occupancyLevel(count, capacity)
  return (
    <Link
      to="/owner/attendance"
      aria-label={`In the gym now: ${count} of ${capacity}, ${level.label}`}
      className="tile flex flex-col rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] lg:p-5"
      style={{ backgroundColor: levelFill(level.key) }}
    >
      <p className="text-base font-extrabold opacity-90">In the gym now</p>
      <p className="mt-auto pt-3 font-dot text-4xl leading-none lg:text-6xl">
        {count}
        <span className="ml-1 text-sm font-bold opacity-70">/ {capacity}</span>
      </p>
      <p className="mt-1 font-heading text-lg font-black leading-tight">{level.label}</p>
      <div className="mt-2 grid grid-cols-4 gap-1" aria-hidden="true">
        {LEVELS.map((l) => (
          <span key={l.key} className={`h-1.5 rounded-full ${l.step <= level.step ? 'bg-black' : 'bg-black/20'}`} />
        ))}
      </div>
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
        <StatGridSkeleton tiles={8} label="Loading overview" />
      ) : (
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <OccupancyStat count={o?.occupancy ?? null} capacity={o?.capacity ?? null} pending={overview.isPending} />
        <Stat to="/owner/attendance" label="Planning to come today" value={arrivals.isPending ? dash : planned === undefined ? dash : String(planned)} />
        <Stat to="/owner/members" label="Members" value={overview.isPending ? dash : n(o?.members ?? null)} note={o ? `${n(o.trainers)} trainers` : undefined} />
        <Stat to="/owner/members" label="Active memberships" value={overview.isPending ? dash : n(o?.activeSubs ?? null)} note={o ? `${n(o.expiring)} ending in 7 days` : undefined} />
        <Stat to="/owner/payments" label="Revenue, last 30 days" value={overview.isPending ? dash : o?.revenue == null ? dash : formatINR(o.revenue)} />
        <Stat to="/owner/complaints" label="Open complaints" value={overview.isPending ? dash : n(o?.openComplaints ?? null)} />
        <Stat to="/owner/registrations" label="Registrations to review" value={overview.isPending ? dash : n(o?.pendingRegs ?? null)} />
        <Stat to="/owner/equipment" label="Open equipment issues" value={overview.isPending ? dash : n(o?.openIssues ?? null)} />
        <Stat to="/owner/plans" label="Active plans" value={overview.isPending ? dash : n(o?.plans ?? null)} />
      </div>
      )}

      <h2 className="mb-3 mt-8 text-xl font-bold">Latest complaints</h2>
      <QueryList query={complaints} emptyTitle="No complaints yet">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)] pc-list">
            {rows.slice(0, 5).map((c) => (
              <li key={c.id}>
                <Link to={`/owner/complaints/${c.id}`} className="block rounded-[var(--radius-lg)] border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-bold">{c.title}</h3>
                    <span className="shrink-0 rounded-full bg-secondary px-3 py-1 font-dot text-sm">{STATUS_LABEL[c.status]}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {CATEGORY_LABEL[c.category]} · {directory.data?.get(c.created_by)?.email ?? 'Member'} · {formatDate(c.created_at)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}
