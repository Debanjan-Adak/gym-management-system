import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Dropdown } from '@/components/shared/Dropdown'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatDate } from '@/lib/format'
import { useGymAvgVisit, useMembers, useSessions, useVisitStats } from './api'
import { formatMinutes } from './ist'

const SUB_STATUS: Record<string, string> = {
  ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', PENDING_PAYMENT: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled',
}

type Sort = 'time' | 'visits' | 'name' | 'recent'
type Tab = 'all' | 'multi' | 'inside'
const SORTS = [
  { value: 'time', label: 'Most workout time' },
  { value: 'visits', label: 'Most visits' },
  { value: 'recent', label: 'Last visit' },
  { value: 'name', label: 'Name' },
] as const
const PERIODS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
] as const

export default function MembersPage() {
  const [sort, setSort] = useState<Sort>('time')
  const [tab, setTab] = useState<Tab>('all')
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['value']>('30')
  const days = Number(period)

  const stats = useVisitStats(days)
  const avg = useGymAvgVisit(days)
  const members = useMembers()
  const sessions = useSessions()

  const sub = useMemo(() => new Map((members.data ?? []).map((m) => [m.user_id, m])), [members.data])
  const inside = useMemo(() => new Set((sessions.data ?? []).filter((x) => x.status === 'ACTIVE').map((x) => x.member_user_id)), [sessions.data])

  const all = stats.data ?? []
  const multi = all.filter((m) => m.multi_visit_days > 0)
  const insideNow = all.filter((m) => inside.has(m.member_user_id))

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Members</h1>

      <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <div className="tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <p className="text-base font-extrabold">Average visit</p>
          <p className="mt-auto pt-3 font-dot text-4xl leading-none lg:text-6xl">{avg.data?.avg_minutes == null ? 'n/a' : formatMinutes(Number(avg.data.avg_minutes))}</p>
          <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">Whole gym, {period} days</p>
        </div>
        <div className="tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <p className="text-base font-extrabold">Visits per day</p>
          <p className="mt-auto pt-3 font-dot text-4xl leading-none lg:text-6xl">{avg.data?.visits_per_day == null ? 'n/a' : String(avg.data.visits_per_day)}</p>
          <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">{avg.data?.sessions ?? 0} finished visits</p>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        <Dropdown label="Period" value={period} options={[...PERIODS]} onChange={setPeriod} />
        <Dropdown label="Sort by" value={sort} options={[...SORTS]} onChange={setSort} />
      </div>
      <div className="mb-4 overflow-x-auto">
        <FilterTabs
          label="Filter members"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'all', label: 'All', count: all.length },
            { id: 'multi', label: 'Several visits a day', count: multi.length },
            { id: 'inside', label: 'Inside now', count: insideNow.length },
          ]}
        />
      </div>

      <QueryList query={stats} emptyTitle="No members yet">
        {(rows) => {
          const filtered = rows.filter((m) => (tab === 'multi' ? m.multi_visit_days > 0 : tab === 'inside' ? inside.has(m.member_user_id) : true))
          const sorted = [...filtered].sort((a, b) =>
            sort === 'time' ? b.total_minutes - a.total_minutes
            : sort === 'visits' ? b.visits - a.visits
            : sort === 'recent' ? (b.last_visit ?? '').localeCompare(a.last_visit ?? '')
            : (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? ''),
          )
          return (
            <ListCard empty={sorted.length === 0 ? 'No members match this filter' : undefined}>
              {sorted.map((m) => {
                const s = sub.get(m.member_user_id)?.subscription
                const suspended = sub.get(m.member_user_id)?.status === 'SUSPENDED'
                return (
                  <ListRow key={m.member_user_id}>
                    <Link to={m.member_user_id} className="block">
                      <RowHead
                        title={m.full_name ?? m.email ?? 'Member'}
                        aside={
                          inside.has(m.member_user_id) ? (
                            <span className="rounded-full bg-[var(--success)] px-3 py-1 font-dot text-sm text-black">In the gym</span>
                          ) : suspended ? (
                            <span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">Suspended</span>
                          ) : (
                            <span className="font-dot text-2xl leading-none">{formatMinutes(m.total_minutes)}</span>
                          )
                        }
                        sub={m.full_name ? m.email : undefined}
                      />
                      <p className="mt-2 text-sm text-muted-foreground">
                        <span className="font-dot text-base">{m.visits}</span> {m.visits === 1 ? 'visit' : 'visits'} on <span className="font-dot text-base">{m.days_visited}</span> {m.days_visited === 1 ? 'day' : 'days'}
                        {m.multi_visit_days > 0 && <> · <span className="font-dot text-base">{m.multi_visit_days}</span> {m.multi_visit_days === 1 ? 'day' : 'days'} with several visits</>}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-faint)]">
                        {s ? `${s.plan_name_snapshot} · ${SUB_STATUS[s.status] ?? s.status} · ends ${formatDate(`${s.end_date}T00:00:00+05:30`)}` : 'No membership'}
                      </p>
                    </Link>
                  </ListRow>
                )
              })}
            </ListCard>
          )
        }}
      </QueryList>
    </>
  )
}
