import { DotUnits } from '@/components/shared/Figure'
import { ChatText, Trash, UsersFour } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Dropdown } from '@/components/shared/Dropdown'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatAgo, formatDate } from '@/lib/format'
import { classLabel, useGroups, useMemberDirectory, type DirectoryRow } from '../staff/members-api'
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

const chip = 'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10'
const tileCls = 'tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 transition-colors hover:bg-foreground/5 lg:p-5'

export default function MembersPage() {
  const [sort, setSort] = useState<Sort>('time')
  const [tab, setTab] = useState<Tab>('all')
  const [visits, setVisits] = useState<Visits>('any')
  const [group, setGroup] = useState('all')
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['value']>('30')
  const days = Number(period)

  const stats = useVisitStats(days)
  const avg = useGymAvgVisit(days)
  const directory = useMemberDirectory()
  const groups = useGroups()
  const sessions = useSessions()

  const statsById = useMemo(() => new Map((stats.data ?? []).map((s) => [s.member_user_id, s])), [stats.data])
  const inside = useMemo(() => new Set((sessions.data ?? []).filter((x) => x.status === 'ACTIVE').map((x) => x.member_user_id)), [sessions.data])

  const all = directory.data ?? []
  const inGroup = (m: DirectoryRow) => group === 'all' || m.group_ids.includes(group)
  const visitOk = (m: DirectoryRow) =>
    visits === 'any' ? true : visits === 'inside' ? inside.has(m.user_id) : (statsById.get(m.user_id)?.multi_visit_days ?? 0) > 0
  const base = all.filter((m) => inGroup(m) && visitOk(m))
  const count = (t: Tab) => base.filter((m) => inTab(m, t)).length
  const groupOptions = [{ value: 'all', label: 'All groups' }, ...(groups.data ?? []).map((g) => ({ value: g.id, label: g.name }))]

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Members</h1>

      <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <Link to="/owner/attendance" className={tileCls}>
          <p className="text-sm font-extrabold lg:text-base">Average visit</p>
          <p className="dot-num mt-auto whitespace-nowrap pt-3 text-3xl lg:text-6xl">{avg.data?.avg_minutes == null ? '–' : <DotUnits text={formatMinutes(Number(avg.data.avg_minutes))} />}</p>
          <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">Whole gym, {period} days</p>
        </Link>
        <Link to="/owner/attendance" className={tileCls}>
          <p className="text-sm font-extrabold lg:text-base">Visits per day</p>
          <p className="dot-num mt-auto whitespace-nowrap pt-3 text-3xl lg:text-6xl">{avg.data?.visits_per_day == null ? '–' : String(avg.data.visits_per_day)}</p>
          <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">{avg.data?.sessions ?? 0} finished visits</p>
        </Link>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <Link to="/owner/groups" className={chip}><UsersFour size={18} aria-hidden="true" />Groups</Link>
        <Link to="/owner/messages" className={chip}><ChatText size={18} aria-hidden="true" />Send messages</Link>
        <Link to="/owner/members/deleted" className={chip}><Trash size={18} aria-hidden="true" />Deleted</Link>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1">
        <Dropdown label="Period" value={period} options={[...PERIODS]} onChange={setPeriod} />
        <Dropdown label="Sort by" value={sort} options={[...SORTS]} onChange={setSort} />
        <Dropdown label="Group" value={group} options={groupOptions} onChange={setGroup} />
        <Dropdown label="Visits" value={visits} options={[...VISITS]} onChange={setVisits}>{visits === 'any' ? 'Any visits' : undefined}</Dropdown>
      </div>
      <div className="mb-4 overflow-x-auto">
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

      <QueryList query={directory} emptyTitle="No members yet">
        {() => {
          const shown = base.filter((m) => inTab(m, tab))
          const s = (id: string) => statsById.get(id)
          const sorted = [...shown].sort((a, b) =>
            sort === 'time' ? (s(b.user_id)?.total_minutes ?? 0) - (s(a.user_id)?.total_minutes ?? 0)
            : sort === 'visits' ? (s(b.user_id)?.visits ?? 0) - (s(a.user_id)?.visits ?? 0)
            : sort === 'recent' ? (s(b.user_id)?.last_visit ?? '').localeCompare(s(a.user_id)?.last_visit ?? '')
            : (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? ''),
          )
          return (
            <ListCard empty={sorted.length === 0 ? 'No members match this filter' : undefined}>
              {sorted.map((m) => {
                const st = s(m.user_id)
                const name = m.full_name ?? m.email ?? 'Member'
                return (
                  <ListItem
                    key={m.user_id}
                    to={m.user_id}
                    avatar={<Avatar name={name} />}
                    who={name}
                    action={st?.last_visit ? `last visited ${formatAgo(st.last_visit)}` : 'has not visited yet'}
                    aside={
                      inside.has(m.user_id) ? (
                        <span className="rounded-full bg-[var(--success)] px-3 py-1 font-dot text-sm text-black">In the gym</span>
                      ) : (
                        <span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{classLabel(m)}</span>
                      )
                    }
                    date={m.sub_plan && m.sub_end ? `${m.sub_plan} · ends ${formatDate(`${m.sub_end}T00:00:00+05:30`)}` : 'No membership'}
                    content={st ? (
                      <>
                        <span className="font-dot text-base">{formatMinutes(st.total_minutes)}</span> trained · <span className="font-dot text-base">{st.visits}</span> {st.visits === 1 ? 'visit' : 'visits'} on <span className="font-dot text-base">{st.days_visited}</span> {st.days_visited === 1 ? 'day' : 'days'}
                        {st.multi_visit_days > 0 && <> · <span className="font-dot text-base">{st.multi_visit_days}</span> {st.multi_visit_days === 1 ? 'day' : 'days'} with several visits</>}
                      </>
                    ) : undefined}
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
