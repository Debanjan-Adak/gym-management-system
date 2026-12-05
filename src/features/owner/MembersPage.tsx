import { DotUnits } from '@/components/shared/Figure'
import { MagnifyingGlass, Plus, SlidersHorizontal } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Dropdown } from '@/components/shared/Dropdown'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, CompactRow, ListCard, RowTag, StatStrip } from '@/components/shared/ListCard'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { QueryList } from '@/components/shared/QueryState'
import { classLabel, idLabel, useFingerprintIds, useGroups, useMemberDirectory, type DirectoryRow } from '../staff/members-api'
import { useGymAvgVisit, useSessions, useVisitStats } from './api'
import { formatMinutes } from './ist'

type Sort = 'time' | 'visits' | 'name' | 'recent'
type Tab = 'all' | 'active' | 'inactive' | 'expired' | 'blocked' | 'frozen'
type Visits = 'any' | 'multi' | 'inside'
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
const VISITS = [
  { value: 'any', label: 'Any' },
  { value: 'multi', label: 'Several visits a day' },
  { value: 'inside', label: 'Inside now' },
] as const

const inTab = (m: DirectoryRow, t: Tab) =>
  t === 'all' ? true
  : t === 'frozen' ? m.member_class === 'ACTIVE' && m.sub_status === 'FROZEN'
  : m.member_class === t.toUpperCase()


export default function MembersPage() {
  const [sort, setSort] = useState<Sort>('time')
  const [tab, setTab] = useState<Tab>('all')
  const [visits, setVisits] = useState<Visits>('any')
  const [group, setGroup] = useState('all')
  const [q, setQ] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const navigate = useNavigate()
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['value']>('30')
  const days = Number(period)

  const stats = useVisitStats(days)
  const avg = useGymAvgVisit(days)
  const directory = useMemberDirectory()
  const groups = useGroups()
  const sessions = useSessions()
  const fingerIds = useFingerprintIds()

  const statsById = useMemo(() => new Map((stats.data ?? []).map((s) => [s.member_user_id, s])), [stats.data])
  const inside = useMemo(() => new Set((sessions.data ?? []).filter((x) => x.status === 'ACTIVE').map((x) => x.member_user_id)), [sessions.data])

  const all = directory.data ?? []
  const inGroup = (m: DirectoryRow) => group === 'all' || m.group_ids.includes(group)
  const visitOk = (m: DirectoryRow) =>
    visits === 'any' ? true : visits === 'inside' ? inside.has(m.user_id) : (statsById.get(m.user_id)?.multi_visit_days ?? 0) > 0
  const base = all.filter((m) => inGroup(m) && visitOk(m))
  const count = (t: Tab) => base.filter((m) => inTab(m, t)).length
  const groupOptions = [{ value: 'all', label: 'All groups' }, ...(groups.data ?? []).map((g) => ({ value: g.id, label: g.name }))]

  const needle = q.trim().toLowerCase()
  const matches = (m: DirectoryRow) => !needle || `${m.full_name ?? ''} ${m.email ?? ''} ${m.phone ?? ''}`.toLowerCase().includes(needle)
  const extra = (period !== '30' ? 1 : 0) + (sort !== 'time' ? 1 : 0) + (group !== 'all' ? 1 : 0) + (visits !== 'any' ? 1 : 0)
  // The number on the right of each row is whatever the list is sorted by.
  const sortValue = (m: DirectoryRow) => {
    const st = statsById.get(m.user_id)
    if (sort === 'visits') return st ? `${st.visits} ${st.visits === 1 ? 'visit' : 'visits'}` : '0 visits'
    if (sort === 'recent') return st?.last_visit ? shortAgo(st.last_visit) : 'Never'
    if (sort === 'time') return st ? formatMinutes(st.total_minutes) : '0 min'
    return undefined
  }

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Members</h1>
        <div className="flex items-center gap-1">
        <Link to="/owner/invitations?add=1" aria-label="Invite a member or trainer" title="Invite a member or trainer" className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
        <RowMenu label="More member pages">
          {(close) => (
            <>
              <MenuItem onClick={() => { close(); navigate('/owner/groups') }}>Groups</MenuItem>
              <MenuItem onClick={() => { close(); navigate('/owner/messages') }}>Send messages</MenuItem>
              <MenuItem onClick={() => { close(); navigate('/owner/members/deleted') }}>Deleted members</MenuItem>
            </>
          )}
        </RowMenu>
        </div>
      </div>

      <StatStrip items={[
        { label: `Average visit · ${period} days`, value: avg.data?.avg_minutes == null ? '–' : formatMinutes(Number(avg.data.avg_minutes)) },
        { label: 'Visits per day', value: avg.data?.visits_per_day ?? '–' },
      ]} />

      <label className="relative mb-3 block">
        <MagnifyingGlass size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or phone" aria-label="Search name or phone" className="h-12 w-full rounded-md border border-[var(--border-strong)] bg-background pl-10 pr-3 text-base text-foreground" />
      </label>

      <div className="mb-3 flex items-stretch gap-2">
        <div className="min-w-0 flex-1">
          <FilterTabs
            label="Filter members"
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'all', label: 'All', count: count('all') },
              { id: 'active', label: 'Active', count: count('active') },
              { id: 'inactive', label: 'Inactive', count: count('inactive') },
              { id: 'expired', label: 'Expired', count: count('expired') },
              { id: 'blocked', label: 'Blocked', count: count('blocked') },
              { id: 'frozen', label: 'Frozen', count: count('frozen') },
            ]}
          />
        </div>
        <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)} className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full border border-[var(--border-strong)] px-4 text-sm font-medium lg:hidden">
          <SlidersHorizontal size={18} aria-hidden="true" />Filters{extra > 0 && <span className="grid size-5 place-items-center rounded-full bg-accent text-xs font-bold text-accent-foreground">{extra}</span>}
        </button>
      </div>
      <div className={`${filtersOpen ? 'grid' : 'hidden'} mb-4 grid-cols-1 gap-y-2 rounded-[var(--radius-lg)] border bg-card p-4 sm:grid-cols-2 sm:gap-x-5 lg:flex lg:flex-wrap lg:border-0 lg:bg-transparent lg:p-0`}>
        <Dropdown label="Period" value={period} options={[...PERIODS]} onChange={setPeriod} />
        <Dropdown label="Sort by" value={sort} options={[...SORTS]} onChange={setSort} />
        <Dropdown label="Group" value={group} options={groupOptions} onChange={setGroup} />
        <Dropdown label="Visits" value={visits} options={[...VISITS]} onChange={setVisits}>{visits === 'any' ? 'Any visits' : undefined}</Dropdown>
      </div>

      <QueryList query={directory} emptyTitle="No members yet">
        {() => {
          const shown = base.filter((m) => inTab(m, tab) && matches(m))
          const s = (id: string) => statsById.get(id)
          const sorted = [...shown].sort((a, b) =>
            sort === 'time' ? (s(b.user_id)?.total_minutes ?? 0) - (s(a.user_id)?.total_minutes ?? 0)
            : sort === 'visits' ? (s(b.user_id)?.visits ?? 0) - (s(a.user_id)?.visits ?? 0)
            : sort === 'recent' ? (s(b.user_id)?.last_visit ?? '').localeCompare(s(a.user_id)?.last_visit ?? '')
            : (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? ''),
          )
          return (
            <ListCard empty={sorted.length === 0 ? (needle ? 'No one matches that search' : 'No members match this filter') : undefined}>
              {sorted.map((m) => {
                const st = s(m.user_id)
                const name = m.full_name ?? m.email ?? 'Member'
                const cls = classLabel(m)
                const v = sortValue(m)
                return (
                  <CompactRow
                    key={m.user_id}
                    to={m.user_id}
                    avatar={<Avatar name={name} />}
                    title={name}
                    tag={inside.has(m.user_id) ? <RowTag tone="good">In gym</RowTag> : cls === 'Active' ? undefined : <RowTag tone={cls === 'Expired' || cls === 'Blocked' ? 'warn' : 'neutral'}>{cls}</RowTag>}
                    meta={[idLabel(fingerIds.data?.get(m.user_id)), m.sub_end ? `Ends ${shortDate(m.sub_end)}` : 'No plan', st?.last_visit ? `seen ${shortAgo(st.last_visit)}` : 'not seen yet'].filter(Boolean).join(' · ')}
                    value={v && (sort === 'time' ? <span className="dot-num whitespace-nowrap text-lg"><DotUnits text={v} /></span> : <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{v}</span>)}
                  />
                )
              })}
            </ListCard>
          )
        }}
      </QueryList>
    </>
  )
}

/** "7 Dec" for a plan end date (IST); the year only matters on the member's own page. */
const shortDate = (day: string) => new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

/** "today", "yesterday", "3 days ago", "2 wk ago" (IST calendar days), short enough for one row line. */
const shortAgo = (iso: string) => {
  const day = (d: Date) => Math.floor((d.getTime() + 5.5 * 3600_000) / 86_400_000)
  const n = day(new Date()) - day(new Date(iso))
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? `${n} days ago` : `${Math.round(n / 7)} wk ago`
}
