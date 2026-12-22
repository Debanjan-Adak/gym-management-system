import { SearchBar, SearchField } from '@/components/shared/SearchField'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { SlidersHorizontal } from '@phosphor-icons/react'
import { AddMemberButton } from '@/components/shared/AddMemberButton'
import { useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { DataToolbar } from '@/components/shared/DataTable'
import { Dropdown } from '@/components/shared/Dropdown'
import { Amount } from '@/components/shared/ListCard'
import { waHref } from '@/lib/contact'
import { MemberCard } from '@/components/shared/MemberCard'
import { dialable } from '@/components/shared/ContactIcons'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { QueryList } from '@/components/shared/QueryState'
import { classLabel, idLabel, useFingerprintIds, useGroups, useMemberDirectory, type DirectoryRow } from '../staff/members-api'
import { useGymAvgVisit, useSessions, useVisitStats } from './api'
import { formatMinutes } from './ist'
import { shortDate } from '@/lib/short'
import { MembersTable } from './MembersTable'
import { useMemberPanel } from './MemberPanel'
import { Kpi } from '@/components/shared/KpiTile'
import { TONE } from '@/components/shared/StatTile'
import { btn, countBadge, tagCls } from '@/components/shared/styles'

type Sort = 'time' | 'visits' | 'name' | 'recent'
type Tab = 'all' | 'active' | 'ending' | 'inactive' | 'expired' | 'blocked' | 'frozen'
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

/** Whole IST days from today to the plan's last day (0 = ends today); null without a plan end. */
const daysLeft = (m: DirectoryRow) => {
  if (!m.sub_end) return null
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
  return Math.round((Date.parse(m.sub_end.slice(0, 10)) - Date.parse(today)) / 86_400_000)
}

/** A renewal reminder, ready to send from the owner's own WhatsApp (the app sends nothing itself). */
function reminder(m: DirectoryRow, n: number) {
  const first = m.full_name?.trim().split(/\s+/)[0] ?? ''
  const when = n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`
  return `Hi ${first}, your ${m.sub_plan ?? 'membership'} ends ${when}. Renew at the front desk to keep coming in.`
}

/** Days left as the row's figure: the dot font, warm when it is today or tomorrow. */
function DaysLeft({ n }: { n: number }) {
  if (n === 0) return <span className={tagCls('bad')}>Today</span>
  return (
    <span className={`dot-num whitespace-nowrap text-[1.375rem] lg:text-[1.625rem] ${n <= 1 ? 'text-[var(--occ-high-bg)]' : ''}`}>
      {n}<span className="fig-unit">{n === 1 ? 'day' : 'days'}</span>
    </span>
  )
}

// Dashboard links: ?show=active | expired | inactive | blocked open that tab; ?show=ends-0-3 (4-7, 8-15) opens
// "Ending soon" narrowed to that range of days left.
const COLS: [string, string][] = [['phone', 'Phone'], ['plan', 'Plan'], ['ends', 'Ends'], ['seen', 'Last visit'], ['visits', 'Visits'], ['time', 'Time'], ['status', 'Status']]
const SHOW_TABS: Tab[] = ['active', 'inactive', 'expired', 'blocked', 'frozen']

const inTab = (m: DirectoryRow, t: Tab, range: [number, number] = [0, 15]) =>
  t === 'all' ? true
  : t === 'ending' ? m.member_class === 'ACTIVE' && (daysLeft(m) ?? -1) >= range[0] && (daysLeft(m) ?? -1) <= range[1]
  : t === 'frozen' ? m.member_class === 'ACTIVE' && m.sub_status === 'FROZEN'
  : m.member_class === t.toUpperCase()


/** The old /owner/members/list address: same filters, now on Members. */
export function MembersListRedirect() {
  return <Navigate to={`/owner/members${useLocation().search}`} replace />
}

export default function MembersPage() {
  const [sort, setSort] = useState<Sort>('time')
  const [params, setParams] = useSearchParams()
  const show = params.get('show') ?? ''
  const ends = /^ends-(\d+)-(\d+)$/.exec(show)
  const range: [number, number] = ends ? [Number(ends[1]), Number(ends[2])] : [0, 15]
  const [hiddenCols, setHiddenCols] = useState<Set<string>>(new Set())
  const [tab, setTabState] = useState<Tab>(ends ? 'ending' : SHOW_TABS.includes(show as Tab) ? (show as Tab) : 'all')
  // Picking a tab by hand drops the dashboard's range, so "Ending soon" then means the full 0–15 days.
  const setTab = (t: Tab) => { setTabState(t); if (show) setParams({}, { replace: true }) }
  const [visits, setVisits] = useState<Visits>('any')
  const [group, setGroup] = useState('all')
  const [q, setQ] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const navigate = useNavigate()
  const panel = useMemberPanel()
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
  const count = (t: Tab) => base.filter((m) => inTab(m, t, range)).length
  const groupOptions = [{ value: 'all', label: 'All groups' }, ...(groups.data ?? []).map((g) => ({ value: g.id, label: g.name }))]

  const needle = q.trim().toLowerCase()
  const matches = (m: DirectoryRow) => !needle || `${m.full_name ?? ''} ${m.email ?? ''} ${m.phone ?? ''} ${idLabel(fingerIds.data?.get(m.user_id)) ?? ''}`.toLowerCase().includes(needle)
  const extra = (period !== '30' ? 1 : 0) + (sort !== 'time' ? 1 : 0) + (group !== 'all' ? 1 : 0) + (visits !== 'any' ? 1 : 0)
  // The number on the right of each row is whatever the list is sorted by.
  const sortValue = (m: DirectoryRow) => {
    const st = statsById.get(m.user_id)
    if (sort === 'visits') return st ? `${st.visits} ${st.visits === 1 ? 'visit' : 'visits'}` : '0 visits'
    if (sort === 'recent') return st?.last_visit ? shortAgo(st.last_visit) : 'Never'
    if (sort === 'time') return st ? formatMinutes(st.total_minutes) : '0 min'
    return undefined
  }

  // The status views are one dropdown with counts, next to the other filters, instead of a row of pills.
  const tabsEl = (
    <Dropdown
      label="Status"
      value={tab}
      onChange={setTab}
      options={([
        ['all', 'All'], ['active', 'Active'], ['ending', ends ? `Ending in ${range[0]}–${range[1]} days` : 'Ending soon'],
        ['inactive', 'Inactive'], ['expired', 'Expired'], ['blocked', 'Blocked'], ['frozen', 'Frozen'],
      ] as [Tab, string][]).map(([value, label]) => ({ value, label: `${label} (${count(value)})` }))}
    />
  )

  const actions = (
<div className="flex items-center gap-1">
        <RowMenu label="More member pages">
          {(close) => (
            <>
              <MenuItem onClick={() => { close(); navigate('/owner/groups') }}>Groups</MenuItem>
              <MenuItem onClick={() => { close(); navigate('/owner/messages') }}>Send messages</MenuItem>
              <MenuItem onClick={() => { close(); navigate('/owner/members/deleted') }}>Deleted members</MenuItem>
            </>
          )}
        </RowMenu>
        <AddMemberButton to="/owner/invitations?add=1" label="Add a member or trainer" />
        </div>
  )
  const count_ = base.filter((m) => inTab(m, tab, range) && matches(m)).length

  return (
    <>
      <div className="relative mb-6 flex flex-wrap items-center gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black max-lg:mr-auto max-lg:max-w-[calc(100%-7rem)]">Members</h1>
        <div className="grid w-full grid-cols-2 gap-3 max-lg:order-last lg:ml-auto lg:w-[32rem]">
          <Kpi chars={7} tone={TONE.refOrange} label="Average visit" value={avg.data?.avg_minutes == null ? '–' : formatMinutes(Number(avg.data.avg_minutes))} loading={avg.isPending} />
          <Kpi chars={7} tone={TONE.refLilac} label="Visits per day" value={String(avg.data?.visits_per_day ?? '–')} loading={avg.isPending} />
        </div>
        <div className="max-lg:absolute max-lg:right-0 max-lg:top-0 lg:hidden">{actions}</div>
      </div>

      {/* Wide screens: the shared table toolbar. Search left, filters beside it, the add button right. */}
      <div className="hidden lg:block">
        <DataToolbar
          search={q}
          onSearch={setQ}
          placeholder="Search name, ID, phone or email"
          status={{ value: tab, onChange: (v) => setTab(v as Tab), options: ([
            ['all', 'All'], ['active', 'Active'], ['ending', ends ? `Ending in ${range[0]}–${range[1]} days` : 'Ending soon'],
            ['inactive', 'Inactive'], ['expired', 'Expired'], ['blocked', 'Blocked'], ['frozen', 'Frozen'],
          ] as [Tab, string][]).map(([value, label]) => ({ value, label, count: count(value) })) }}
          filters={
            <>
              <Dropdown label="Period" value={period} options={[...PERIODS]} onChange={setPeriod} />
              <Dropdown label="Group" value={group} options={groupOptions} onChange={setGroup} />
              <Dropdown label="Visits" value={visits} options={[...VISITS]} onChange={setVisits}>{visits === 'any' ? 'Any visits' : undefined}</Dropdown>
            </>
          }
          columns={COLS.map(([id, label]) => ({ id, label, visible: !hiddenCols.has(id), onToggle: (v) => setHiddenCols((h) => { const n = new Set(h); if (v) n.delete(id); else n.add(id); return n }) }))}
          action={<><p className="text-xs text-muted-foreground"><span className="font-semibold tabular-nums text-foreground">{count_}</span> {count_ === 1 ? 'member' : 'members'}</p><AddMemberButton to="/owner/invitations?add=1" label="Add a member or trainer" /></>}
        />
      </div>
      <div className="lg:hidden">
      <SearchBar count={base.filter((m) => inTab(m, tab, range) && matches(m)).length} noun={['member', 'members']} filters={
      <div className="flex items-stretch gap-2">
        <div className="min-w-0 flex-1">
          {tabsEl}
        </div>
        <button type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)} className={btn('secondary', 'lg', 'shrink-0 lg:hidden')}>
          <SlidersHorizontal size={18} aria-hidden="true" />Filters{extra > 0 && <span className={countBadge}>{extra}</span>}
        </button>
      </div>
      }>
        <SearchField value={q} onChange={setQ} label="Search name, ID, phone or email" />
      </SearchBar>
      <div className={`${filtersOpen ? 'grid' : 'hidden'} mb-4 grid-cols-1 gap-y-2 rounded-[var(--radius-lg)] border bg-card p-4 sm:grid-cols-2 sm:gap-x-6`}>
        <Dropdown label="Period" value={period} options={[...PERIODS]} onChange={setPeriod} />
        <Dropdown label="Sort by" value={sort} options={[...SORTS]} onChange={setSort} />
        <Dropdown label="Group" value={group} options={groupOptions} onChange={setGroup} />
        <Dropdown label="Visits" value={visits} options={[...VISITS]} onChange={setVisits}>{visits === 'any' ? 'Any visits' : undefined}</Dropdown>
      </div>
      </div>

      <QueryList skeleton={<TableSkeleton toolbar={false} phoneList cols={7} />} query={directory} emptyTitle="No members yet" emptyHint="Tap + to send a registration link.">
        {() => {
          const shown = base.filter((m) => inTab(m, tab, range) && matches(m))
          const s = (id: string) => statsById.get(id)
          const ending = tab === 'ending'
          const sorted = [...shown].sort((a, b) =>
            ending ? (daysLeft(a) ?? 0) - (daysLeft(b) ?? 0)
            : sort === 'time' ? (s(b.user_id)?.total_minutes ?? 0) - (s(a.user_id)?.total_minutes ?? 0)
            : sort === 'visits' ? (s(b.user_id)?.visits ?? 0) - (s(a.user_id)?.visits ?? 0)
            : sort === 'recent' ? (s(b.user_id)?.last_visit ?? '').localeCompare(s(a.user_id)?.last_visit ?? '')
            : (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? ''),
          )
          return (
            <>
            <div onClickCapture={panel.onClickCapture}><MembersTable onOpen={panel.open} empty={needle ? 'No one matches that search' : 'No members match this filter'} hidden={hiddenCols} rows={sorted} stats={statsById} inside={inside} fingerIds={fingerIds.data} daysLeft={daysLeft} ago={shortAgo} remind={(m, n) => waHref(m.phone, reminder(m, n))} /></div>
            <div className="lg:hidden">
              {sorted.length === 0 ? <p className="py-8 text-center text-base text-muted-foreground">{needle ? 'No one matches that search' : 'No members match this filter'}</p> : (
              <ul className="flex flex-col gap-2">
                {sorted.map((m) => {
                  const name = m.full_name ?? m.email ?? 'Member'
                  const cls = classLabel(m)
                  const v = sortValue(m)
                  const left = daysLeft(m)
                  const num = dialable(m.phone)
                  const wa = left !== null && left <= 7 ? waHref(m.phone, reminder(m, left)) : null
                  const isIn = inside.has(m.user_id)
                  const soon = cls === 'Active' && left !== null && left <= 7
                  return (
                    <MemberCard
                      key={m.user_id}
                      to={m.user_id}
                      name={name}
                      avatarPath={m.avatar_path}
                      phone={m.phone ?? null}
                      state={isIn ? 'In gym' : soon ? 'Expiring soon' : cls === 'Active' ? '' : cls}
                      tone={isIn ? 'inside' : soon ? 'soon' : cls === 'Active' ? 'active' : cls === 'Expired' || cls === 'Blocked' ? 'gone' : 'other'}
                      meta={[m.sub_plan, m.sub_end ? `ends ${shortDate(m.sub_end)}` : 'no plan'].filter(Boolean).join(' · ')}
                      figure={ending && left !== null ? <DaysLeft n={left} /> : v ? <Amount value={v} /> : undefined}
                      menu={(close) => (
                        <>
                          <MenuItem onClick={() => { close(); navigate(m.user_id) }}>Open profile</MenuItem>
                          <MenuItem disabled={!num} onClick={() => { close(); window.location.href = `tel:${num}` }}>Call</MenuItem>
                          <MenuItem disabled={!num} onClick={() => { close(); window.open(`https://wa.me/${num?.replace('+', '')}`, '_blank', 'noopener') }}>WhatsApp</MenuItem>
                          {wa && <MenuItem onClick={() => { close(); window.open(wa, '_blank', 'noopener') }}>Send renewal reminder</MenuItem>}
                        </>
                      )}
                    />
                  )
                })}
              </ul>)}
            </div>
            </>
          )
        }}
      </QueryList>
      {panel.element}
    </>
  )
}

/** "7 Dec" for a plan end date (IST); the year only matters on the member's own page. */

/** "today", "yesterday", "3 days ago", "2 wk ago" (IST calendar days), short enough for one row line. */
const shortAgo = (iso: string) => {
  const day = (d: Date) => Math.floor((d.getTime() + 5.5 * 3600_000) / 86_400_000)
  const n = day(new Date()) - day(new Date(iso))
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? `${n} days ago` : `${Math.round(n / 7)} wk ago`
}
