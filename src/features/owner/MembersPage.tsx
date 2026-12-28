import { ChatText, Plus } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router'
import { ColumnsMenu, DataToolbar } from '@/components/shared/DataTable'
import { FilterPick } from '@/components/shared/FilterChips'
import { QueryList } from '@/components/shared/QueryState'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { Block, PageHead, RowGroup, type Tone } from '@/components/kit'
import { waHref } from '@/lib/contact'
import { useGymProfile } from '@/features/public/api'
import { planText } from '../staff/comms/wa-text'
import { SelectionBar, useSelection } from '../staff/AddToGroup'
import { type DirectoryRow } from '../staff/members-api'
import { MemberCards } from '../staff/MemberCards'
import { MemberFilters, useMemberList } from '../staff/members-filter'
import { useSessions, useVisitStats } from './api'
import { planDaysLeft } from './ist'
import { MembersTable } from './MembersTable'
import { useMemberPanel, useWide } from './MemberPanel'
import { openRegister } from '@/features/staff/windows'
import { SelectField } from '@/components/shared/Field'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { btn } from '@/components/shared/styles'

type Tab = 'all' | 'active' | 'ending' | 'inactive' | 'expired' | 'blocked' | 'frozen'
type Visits = 'any' | 'multi' | 'inside'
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
  const panel = useMemberPanel()
  const wide = useWide()
  const navigate = useNavigate()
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
  const more = (
    <RowMenu label="More for members">
      {(close) => (
        <>
          <MenuItem onClick={() => { close(); navigate('/owner/groups') }}>Groups</MenuItem>
          <MenuItem onClick={() => { close(); navigate('/owner/members/deleted') }}>Deleted members</MenuItem>
        </>
      )}
    </RowMenu>
  )

  return (
    <>
      <PageHead
        title="Members"
        // On a PC both sit on the toolbar; a phone has its own Add member button, always in reach of the thumb.
        actions={wide ? [] : [{ label: 'Send messages', Icon: ChatText, to: '/owner/messages' }]}
      />

      {wide && <div className="mb-4 grid grid-cols-4 gap-2">
        {counts.map((c) => (
          <Block key={c.tab} tone={c.tone} label={c.label} figure={figure(c.tab)} fit={fit} loading={loading} onOpen={() => setTab(c.tab)} />
        ))}
      </div>}

      <DataToolbar
        search={list.q}
        onSearch={list.setQ}
        placeholder="Name or ID"
        filters={
          <>
            <FilterPick label="Status" usual="all" value={tab} onChange={setTab} options={statusOptions.map(([value, label]) => ({ value, label: value === 'all' ? (wide ? 'Any status' : 'All members') : `${label} (${count(value)})` }))} />
            <MemberFilters
              list={list} shown={shown.length} extraCount={(visits !== 'any' ? 1 : 0) + (period !== '30' ? 1 : 0)} onClearExtra={() => { setVisits('any'); setPeriod('30') }}
              extra={<>
                <SelectField label="Visits" value={visits} onChange={(e) => setVisits(e.target.value as Visits)}>{VISITS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}</SelectField>
                <SelectField label="Period" value={period} onChange={(e) => setPeriod(e.target.value as typeof period)}>{PERIODS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}</SelectField>
              </>}
            />
            {wide && <ColumnsMenu columns={COLS.map(([id, label]) => ({ id, label, visible: !hiddenCols.has(id), onToggle: () => setHiddenCols((h) => { const n = new Set(h); if (!n.delete(id)) n.add(id); return n }) }))} />}
          </>
        }
        action={wide ? (
          <>
            <Link to="/owner/messages" className={btn('secondary', 'lg')}><ChatText weight="fill" aria-hidden="true" />Message</Link>
            <button type="button" onClick={() => openRegister('MEMBER')} className={btn('primary', 'lg')}><Plus weight="bold" aria-hidden="true" />Add member</button>
          </>
        ) : more}
      />
      {wide && (
        <div className="flex min-h-12 items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">{listTitle} <span className="ml-2 tabular-nums text-muted-foreground" aria-live="polite">{directory.data ? shown.length : ''}</span></h2>
          {more}
        </div>
      )}

      <QueryList skeleton={wide ? <TableSkeleton toolbar={false} cols={7} /> : <RowGroup title={listTitle} loading skeletonRows={5} />} query={directory} emptyTitle="No members yet" emptyHint="Tap + to send a registration link.">
        {() => {
          const s = (id: string) => statsById.get(id)
          const sorted = list.ranked([...shown].sort((a, b) =>
            tab === 'ending' ? (daysLeft(a) ?? 0) - (daysLeft(b) ?? 0)
            : wide ? (s(b.user_id)?.total_minutes ?? 0) - (s(a.user_id)?.total_minutes ?? 0)
            : (a.full_name ?? a.email ?? '').localeCompare(b.full_name ?? b.email ?? ''),
          ))
          if (wide) return <div onClickCapture={panel.onClickCapture}><MembersTable selection={selection} onOpen={panel.open} empty={emptyText} hidden={hiddenCols} rows={sorted} stats={statsById} inside={inside} fingerIds={fingerIds.data} daysLeft={daysLeft} ago={shortAgo} remind={(m, n) => waHref(m.phone, planText(m.full_name, m.sub_plan, n, gym))} /></div>
          return (
            <>
            <SelectionBar members={sorted.filter((m) => selection.picked.has(m.user_id))} onClear={selection.clear} />
            <MemberCards owner rows={sorted} ids={fingerIds.data} selection={selection} inside={inside} gym={gym} />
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
