import { Link } from 'react-router'
import { QueryList } from '@/components/shared/QueryState'
import { formatDate, formatINR } from '@/lib/format'
import { CATEGORY_LABEL, STATUS_LABEL } from '../member/complaints/api'
import { useExpectedArrivals } from '../member/api'
import { useAllComplaints, useDirectory, useOverview } from './api'

const dash = '—'
const n = (v: number | null) => (v === null ? dash : String(v))

function Stat({ to, label, value, note }: { to?: string; label: string; value: string; note?: string }) {
  const body = (
    <>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 font-heading text-4xl font-black leading-none">{value}</p>
      {note && <p className="mt-2 text-xs text-[var(--text-faint)]">{note}</p>}
    </>
  )
  const cls = 'rounded-[var(--radius-lg)] border bg-card p-4'
  return to ? <Link to={to} className={`block ${cls}`}>{body}</Link> : <div className={cls}>{body}</div>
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

      <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
        <Stat to="/owner/attendance" label="In the gym now" value={overview.isPending ? dash : n(o?.occupancy ?? null)} note={o?.capacity ? `Capacity ${o.capacity}` : 'Capacity not set'} />
        <Stat to="/owner/attendance" label="Planning to come today" value={arrivals.isPending ? dash : planned === undefined ? dash : String(planned)} note="Tap for the hourly forecast" />
        <Stat to="/owner/members" label="Members" value={overview.isPending ? dash : n(o?.members ?? null)} note={o ? `${n(o.trainers)} trainers` : undefined} />
        <Stat to="/owner/members" label="Active memberships" value={overview.isPending ? dash : n(o?.activeSubs ?? null)} note={o ? `${n(o.expiring)} ending in 7 days` : undefined} />
        <Stat to="/owner/payments" label="Revenue, last 30 days" value={overview.isPending ? dash : o?.revenue == null ? dash : formatINR(o.revenue)} />
        <Stat to="/owner/complaints" label="Open complaints" value={overview.isPending ? dash : n(o?.openComplaints ?? null)} />
        <Stat to="/owner/registrations" label="Registrations to review" value={overview.isPending ? dash : n(o?.pendingRegs ?? null)} />
        <Stat to="/owner/equipment" label="Open equipment issues" value={overview.isPending ? dash : n(o?.openIssues ?? null)} />
        <Stat to="/owner/plans" label="Active plans" value={overview.isPending ? dash : n(o?.plans ?? null)} />
      </div>

      <h2 className="mb-3 mt-8 text-xl font-extrabold">Latest complaints</h2>
      <QueryList query={complaints} emptyTitle="No complaints yet.">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {rows.slice(0, 5).map((c) => (
              <li key={c.id}>
                <Link to={`/owner/complaints/${c.id}`} className="block rounded-[var(--radius-lg)] border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-extrabold">{c.title}</h3>
                    <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs">{STATUS_LABEL[c.status]}</span>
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
