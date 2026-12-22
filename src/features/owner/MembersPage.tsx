import { ChatText, Plus } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { dialable } from '@/components/shared/ContactIcons'
import { ColumnsMenu, DataToolbar } from '@/components/shared/DataTable'
import { FilterPick } from '@/components/shared/FilterChips'
import { Avatar } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { toneOf } from '@/components/shared/StatusTag'
import { Block, PageHead, Row, RowGroup, type Tone } from '@/components/kit'
import { waHref } from '@/lib/contact'
import { shortDate } from '@/lib/short'
import { useGymProfile } from '@/features/public/api'
import { planText } from '../staff/comms/wa-text'
import { PickRow, SelectionBar, useSelection } from '../staff/AddToGroup'
import { classLabel, type DirectoryRow } from '../staff/members-api'
import { ClearFilters, useMemberList } from '../staff/members-filter'
import { useSessions, useVisitStats } from './api'
import { formatMinutes, planDaysLeft } from './ist'
import { MembersTable } from './MembersTable'
import { useMemberPanel, useWide } from './MemberPanel'
import { openRegister } from '@/features/staff/windows'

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
const VISITS: { value: Visits; label: string }[] = [
  { value: 'any', label: 'Any visits' },
  { value: 'inside', label: 'Inside now' },
  { value: 'multi', label: 'Several visits a day' },
]

/** Null without a plan end. */
const daysLeft = (m: DirectoryRow) => (m.sub_end ? planDaysLeft(m.sub_end) : null)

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
  const list = useMemberList()
  const { directory, fingerIds } = list
  const selection = useSelection()
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const navigate = useNavigate()
  const panel = useMemberPanel()
  const wide = useWide()
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['value']>('30')
  const days = Number(period)

  const stats = useVisitStats(days)
  const sessions = useSessions()

  const statsById = useMemo(() => new Map((stats.data ?? []).map((s) => [s.member_user_id, s])), [stats.data])
  const inside = useMemo(() => new Set((sessions.data ?? []).filter((x) => x.status === 'ACTIVE').map((x) => x.member_user_id)), [sessions.data])

  const visitOk = (m: DirectoryRow) =>
    visits === 'any' ? true : visits === 'inside' ? inside.has(m.user_id) : (statsById.get(m.user_id)?.multi_visit_days ?? 0) > 0
  const base = list.rows.filter(visitOk)
  const count = (t: Tab) => base.filter((m) => inTab(m, t, range)).length
  // The number on the right of each row is whatever the list is sorted by.
  const sortValue = (m: DirectoryRow) => {
    const st = statsById.get(m.user_id)
    if (sort === 'visits') return st ? `${st.visits} ${st.visits === 1 ? 'visit' : 'visits'}` : '0 visits'
    if (sort === 'recent') return st?.last_visit ? shortAgo(st.last_visit) : 'Never'
    if (sort === 'time') return st ? formatMinutes(st.total_minutes) : '0 min'
    return undefined
  }

  const shown = base.filter((m) => inTab(m, tab, range))
  const statusOptions = ([
    ['all', 'All'], ['active', 'Active'], ['ending', ends ? `Ending in ${range[0]}–${range[1]} days` : 'Ending soon'],
    ['inactive', 'Inactive'], ['expired', 'Expired'], ['blocked', 'Blocked'], ['frozen', 'Frozen'],
  ] as [Tab, string][])
  const tabName = statusOptions.find(([v]) => v === tab)?.[1] ?? 'All'
  const listTitle = tab === 'all' ? 'All members' : tabName
  const emptyText = 'No one matches'
  const loading = directory.isPending
  const counts: { tab: Tab; label: string; tone: Tone }[] = [
    { tab: 'all', label: 'Members', tone: 'orange' },
    { tab: 'active', label: 'Active', tone: 'lilac' },
    { tab: 'ending', label: 'Ending', tone: 'pink' },
    { tab: 'expired', label: 'Expired', tone: 'yellow' },
  ]
  const figure = (t: Tab) => (directory.data ? String(count(t)) : '–')
  const fit = counts.map((c) => figure(c.tab)).reduce((a, b) => (b.length > a.length ? b : a), '000')

  return (
    <>
      <PageHead
        title="Members"
        actions={[
          { label: 'Send messages', Icon: ChatText, to: '/owner/messages' },
          { label: 'Register member', Icon: Plus, onClick: () => openRegister('MEMBER') },
        ]}
      />

      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {counts.map((c) => (
          <Block key={c.tab} tone={c.tone} label={c.label} figure={figure(c.tab)} fit={fit} loading={loading} onOpen={() => setTab(c.tab)} />
        ))}
      </div>

      <DataToolbar
        search={list.q}
        onSearch={list.setQ}
        placeholder="Search members"
        filters={
          <>
            {list.filters}
            <FilterPick label="Status" usual="all" value={tab} onChange={setTab} options={statusOptions.map(([value, label]) => ({ value, label: value === 'all' ? 'Any status' : `${label} (${count(value)})` }))} />
            <FilterPick label="Visits" usual="any" value={visits} onChange={setVisits} options={VISITS} />
            {!wide && <FilterPick label="Sort by" usual="time" value={sort} options={[...SORTS]} onChange={setSort} />}
            {wide && <FilterPick label="Period" usual="30" value={period} options={[...PERIODS]} onChange={setPeriod} />}
            {wide && <ColumnsMenu columns={COLS.map(([id, label]) => ({ id, label, visible: !hiddenCols.has(id), onToggle: () => setHiddenCols((h) => { const n = new Set(h); if (!n.delete(id)) n.add(id); return n }) }))} />}
            {(list.filtered || tab !== 'all' || visits !== 'any') && <ClearFilters onClick={() => { list.clear(); setTab('all'); setVisits('any') }} />}
          </>
        }
        stacked
        action={wide
          ? <h2 className="text-lg font-extrabold">{listTitle} <span className="ml-2 tabular-nums text-muted-foreground" aria-live="polite">{directory.data ? shown.length : ''}</span></h2>
          : <button type="button" aria-label="Select members" aria-pressed={selection.selecting} onClick={selection.toggle} className="h-12 rounded-full bg-secondary px-4 text-base font-bold aria-pressed:bg-accent aria-pressed:text-accent-foreground">Select</button>}
      />

      <QueryList skeleton={wide ? <TableSkeleton toolbar={false} cols={7} /> : <RowGroup title={listTitle} loading skeletonRows={5} />} query={directory} emptyTitle="No members yet" emptyHint="Tap + to send a registration link.">
        {() => {
          const s = (id: string) => statsById.get(id)
          const sorted = [...shown].sort((a, b) =>
            tab === 'ending' ? (daysLeft(a) ?? 0) - (daysLeft(b) ?? 0)
            : sort === 'time' ? (s(b.user_id)?.total_minutes ?? 0) - (s(a.user_id)?.total_minutes ?? 0)
            : sort === 'visits' ? (s(b.user_id)?.visits ?? 0) - (s(a.user_id)?.visits ?? 0)
            : sort === 'recent' ? (s(b.user_id)?.last_visit ?? '').localeCompare(s(a.user_id)?.last_visit ?? '')
            : (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? ''),
          )
          if (wide) return <div onClickCapture={panel.onClickCapture}><MembersTable selection={selection} onOpen={panel.open} empty={emptyText} hidden={hiddenCols} rows={sorted} stats={statsById} inside={inside} fingerIds={fingerIds.data} daysLeft={daysLeft} ago={shortAgo} remind={(m, n) => waHref(m.phone, planText(m.full_name, m.sub_plan, n, gym))} /></div>
          return (
            <>
            <SelectionBar members={sorted.filter((m) => selection.picked.has(m.user_id))} onClear={selection.clear} />
            <RowGroup title={listTitle} count={sorted.length} empty={emptyText}>
              {sorted.map((m) => {
                const name = m.full_name ?? m.email ?? 'Member'
                const cls = classLabel(m)
                const left = daysLeft(m)
                const num = dialable(m.phone)
                const wa = left !== null && left <= 7 ? waHref(m.phone, planText(m.full_name, m.sub_plan, left, gym)) : null
                const isIn = inside.has(m.user_id)
                const soon = cls === 'Active' && left !== null && left <= 7
                const ending = m.sub_end ? `Till ${shortDate(m.sub_end)}` : 'No plan'
                const state = isIn ? { label: 'In gym', tone: 'good' as const }
                  : soon ? { label: left === 0 ? 'Today' : left === 1 ? '1 day' : `${left} days`, tone: 'warn' as const }
                  : cls === 'Active' ? null
                  : { label: cls, tone: toneOf(cls) }
                const value = sort === 'name' ? undefined : sortValue(m)
                const on = selection.picked.has(m.user_id)
                if (selection.selecting) return <PickRow key={m.user_id} name={name} line={m.sub_plan ?? 'No plan'} on={on} onChange={(v) => selection.pick([m.user_id], v)} />
                return (
                  <Row
                    key={m.user_id}
                    to={m.user_id}
                    title={name}
                    avatar={<Avatar name={name} path={m.avatar_path} />}
                    line={sort !== 'time' && value ? value : ending}
                    status={state ?? undefined}
                    menu={
                      <RowMenu label={`Actions for ${name}`}>
                        {(close) => (
                          <>
                            <MenuItem onClick={() => { close(); navigate(m.user_id) }}>Open profile</MenuItem>
                            <MenuItem disabled={!num} onClick={() => { close(); window.location.href = `tel:${num}` }}>Call</MenuItem>
                            <MenuItem disabled={!num} onClick={() => { close(); window.open(`https://wa.me/${num?.replace('+', '')}`, '_blank', 'noopener') }}>WhatsApp</MenuItem>
                            {wa && <MenuItem onClick={() => { close(); window.open(wa, '_blank', 'noopener') }}>Send renewal reminder</MenuItem>}
                          </>
                        )}
                      </RowMenu>
                    }
                  />
                )
              })}
            </RowGroup>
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
