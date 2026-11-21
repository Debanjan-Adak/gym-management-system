import { CsvButton } from '@/components/shared/ListToolbar'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Fingerprint, MagnifyingGlass, SlidersHorizontal } from '@phosphor-icons/react'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { QueryList } from '@/components/shared/QueryState'
import { StatTile } from '@/components/shared/StatTile'
import { Select } from '@/components/shared/Select'
import { downloadCsv } from '@/lib/csv'
import { formatAgo, formatDate, formatDateTime, formatDuration, formatTime } from '@/lib/format'
import { useOccupancy, useTrainersPresent } from '../member/api'
import { useDevices, useDirectory, useStaff } from './api'
import { useEventLogRange, useSessionsRange } from './attendance-api'
import { addDays, istParts, mondayOf, todayIst } from './ist'
import { ForecastPanel } from './ForecastPanel'

const REASON: Record<string, string> = {
  unknown_member_identifier: 'Fingerprint not linked to a member',
  already_inside: 'Already checked in',
  no_active_session: 'Exit with no check-in',
  exit_before_entry: 'Exit time before check-in',
  too_soon: 'Second tap within 10 seconds, ignored',
  not_an_active_member_or_trainer: 'Person is not an active member or trainer',
  membership_expired: 'Membership expired, door stayed shut',
  membership_frozen: 'Membership frozen, door stayed shut',
}

type Tab = 'expected' | 'sessions' | 'log'
const TABS: { id: Tab; label: string }[] = [
  { id: 'expected', label: 'Expected today' },
  { id: 'sessions', label: 'Visits' },
  { id: 'log', label: 'Fingerprint log' },
]

type RangeKind = 'today' | 'yesterday' | 'week' | 'month' | '30d' | 'custom'
const RANGES: { id: RangeKind; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'custom', label: 'Custom' },
]
const PAGE = 500
const field = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-3 text-base text-foreground'
const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s)

/** Every filter lives in the address, so a refresh or shared link shows the same list. */
function useFilters() {
  const [params, setParams] = useSearchParams()
  const today = todayIst()
  const get = (k: string, allowed: readonly string[], fallback: string) => {
    const v = params.get(k)
    return v && allowed.includes(v) ? v : fallback
  }
  const kind = get('range', RANGES.map((r) => r.id), 'week') as RangeKind
  let from = today
  let to = today
  if (kind === 'yesterday') from = to = addDays(today, -1)
  else if (kind === 'week') { from = mondayOf(today); to = addDays(from, 6) }
  else if (kind === 'month') { from = `${today.slice(0, 7)}-01`; const d = new Date(`${from}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + 1, 0); to = d.toISOString().slice(0, 10) }
  else if (kind === '30d') from = addDays(today, -29)
  else if (kind === 'custom') {
    from = isDate(params.get('from')) ? params.get('from')! : addDays(today, -29)
    to = isDate(params.get('to')) ? params.get('to')! : today
    if (to < from) to = from
  }
  const set = (patch: Record<string, string | null>) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === '') n.delete(k)
        else n.set(k, v)
      }
      return n
    }, { replace: true })
  const clear = (keys: string[]) => set(Object.fromEntries(keys.map((k) => [k, null])))
  return { params, get, set, clear, kind, from, to }
}
type Filters = ReturnType<typeof useFilters>

function SearchBox({ f, label }: { f: Filters; label: string }) {
  const urlQ = f.params.get('q') ?? ''
  const [text, setText] = useState(urlQ)
  // Wait for a pause in typing before filtering.
  useEffect(() => {
    const t = setTimeout(() => f.set({ q: text.trim() || null }), 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  return (
    <label className="relative block w-full lg:max-w-xs">
      <MagnifyingGlass size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder={label} aria-label={label} className={`${field} pl-10`} />
    </label>
  )
}

type Opts = readonly (readonly [string, string])[]
function Pick({ f, k, label, opts, def }: { f: Filters; k: string; label: string; opts: Opts; def: string }) {
  const v = f.get(k, opts.map((o) => o[0]), def)
  return (
    <label className="flex min-w-0 flex-col gap-1.5 text-sm text-muted-foreground lg:w-44">
      {label}
      <Select aria-label={label} value={v} onChange={(e) => f.set({ [k]: e.target.value === def ? null : e.target.value })} className="h-12 w-full px-3 text-base text-foreground">
        {opts.map(([id, l]) => <option key={id} value={id}>{l}</option>)}
      </Select>
    </label>
  )
}

/** Date range and search always; the rest behind one Filters button on phones, all in one row on desktop. */
function Toolbar({ f, searchLabel, extra, secondary, onExport, exportDisabled }: {
  f: Filters; searchLabel: string; extra: string[]; secondary: React.ReactNode; onExport: () => void; exportDisabled: boolean
}) {
  const [open, setOpen] = useState(false)
  const active = extra.filter((k) => f.params.get(k)).length
  const exportBtn = (cls: string) => (exportDisabled ? null : <span className={cls}><CsvButton onClick={onExport} /></span>)
  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <FilterTabs label="Date range" value={f.kind} onChange={(id) => f.set({ range: id === 'week' ? null : id, from: id === 'custom' ? f.from : null, to: id === 'custom' ? f.to : null })} tabs={RANGES} />
        <SearchBox f={f} label={searchLabel} />
        <div className="flex gap-2 lg:hidden">
          <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] text-sm font-medium">
            <SlidersHorizontal size={18} aria-hidden="true" /> Filters
            {active > 0 && <span className="rounded-full bg-accent px-2 text-xs font-semibold text-black">{active}</span>}
          </button>
          {active > 0 && <button type="button" onClick={() => f.clear(extra)} className="h-12 rounded-full px-4 text-sm font-medium text-muted-foreground">Clear</button>}
          {exportBtn('flex')}
        </div>
        {exportBtn('hidden lg:ml-auto lg:flex')}
      </div>
      {f.kind === 'custom' && (
        <div className="grid max-w-md grid-cols-2 gap-2">
          <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">From
            <input type="date" className={field} value={f.from} max={f.to} onChange={(e) => e.target.value && f.set({ from: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">To
            <input type="date" className={field} value={f.to} min={f.from} onChange={(e) => e.target.value && f.set({ to: e.target.value })} />
          </label>
        </div>
      )}
      <div className={`${open ? 'grid' : 'hidden'} grid-cols-2 gap-2 lg:flex lg:flex-wrap lg:items-end lg:gap-3`}>
        {secondary}
        {active > 0 && <button type="button" onClick={() => f.clear(extra)} className="hidden h-12 rounded-full px-4 text-sm font-medium text-muted-foreground lg:block">Clear</button>}
      </div>
    </div>
  )
}

function LoadMore({ shown, limit, max, onMore, busy }: { shown: number; limit: number; max: number; onMore: () => void; busy: boolean }) {
  if (shown < limit) return null
  if (limit >= max) return <p className="mt-3 text-center text-sm text-muted-foreground">Showing the latest {shown}. Narrow the date range to see older ones.</p>
  return <button type="button" onClick={onMore} disabled={busy} className="mt-3 h-12 w-full rounded-full border border-[var(--border-strong)] text-sm font-medium disabled:opacity-50">Load more</button>
}

const WHO = [['all', 'Everyone'], ['member', 'Members'], ['trainer', 'Trainers']] as const
const STATUS = [['all', 'All'], ['inside', 'Inside now'], ['finished', 'Finished'], ['auto', 'Auto-closed']] as const
const SORT = [['newest', 'Newest'], ['oldest', 'Oldest'], ['longest', 'Longest visit'], ['shortest', 'Shortest visit'], ['name', 'Name A–Z']] as const
const EXTRA = ['who', 'status', 'sort']

function Sessions() {
  const f = useFilters()
  const [limit, setLimit] = useState(PAGE)
  const query = useSessionsRange(f.from, f.to, limit)
  const directory = useDirectory()
  const staff = useStaff()
  const trainerIds = useMemo(() => new Set((staff.data ?? []).filter((r) => r.role === 'TRAINER' && r.status === 'ACTIVE').map((r) => r.user_id)), [staff.data])
  const who = f.get('who', WHO.map((o) => o[0]), 'all')
  const status = f.get('status', STATUS.map((o) => o[0]), 'all')
  const sort = f.get('sort', SORT.map((o) => o[0]), 'newest')
  const q = (f.params.get('q') ?? '').toLowerCase()
  const nameOf = (id: string) => { const p = directory.data?.get(id); return p?.full_name ?? p?.email ?? 'Member' }

  const rows = useMemo(() => {
    const ms = (s: { check_in: string; check_out: string | null }) => (s.check_out ? new Date(s.check_out).getTime() - new Date(s.check_in).getTime() : -1)
    const list = (query.data ?? []).filter((s) => {
      if (who === 'trainer' && !trainerIds.has(s.member_user_id)) return false
      if (who === 'member' && trainerIds.has(s.member_user_id)) return false
      if (status === 'inside' && s.check_out) return false
      if (status === 'finished' && !(s.check_out && s.status !== 'MANUALLY_CLOSED')) return false
      if (status === 'auto' && s.status !== 'MANUALLY_CLOSED') return false
      if (q) {
        const p = directory.data?.get(s.member_user_id)
        if (!`${p?.full_name ?? ''} ${p?.email ?? ''}`.toLowerCase().includes(q)) return false
      }
      return true
    })
    const by: Record<string, (a: (typeof list)[0], b: (typeof list)[0]) => number> = {
      newest: (a, b) => b.check_in.localeCompare(a.check_in),
      oldest: (a, b) => a.check_in.localeCompare(b.check_in),
      longest: (a, b) => ms(b) - ms(a),
      shortest: (a, b) => (ms(a) < 0 ? 1 : ms(b) < 0 ? -1 : ms(a) - ms(b)),
      name: (a, b) => nameOf(a.member_user_id).localeCompare(nameOf(b.member_user_id)),
    }
    return list.sort(by[sort])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query.data, directory.data, trainerIds, who, status, sort, q])

  const summary = useMemo(() => {
    const done = rows.filter((s) => s.check_out)
    const avg = done.length ? done.reduce((t, s) => t + (new Date(s.check_out!).getTime() - new Date(s.check_in).getTime()), 0) / done.length : null
    const perDay = new Map<string, number>()
    for (const s of rows) { const d = istParts(s.check_in).date; perDay.set(d, (perDay.get(d) ?? 0) + 1) }
    const busiest = [...perDay.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]
    const avgText = avg === null ? '–' : formatDuration('1970-01-01T00:00:00Z', new Date(avg).toISOString())
    return [
      `${rows.length} ${rows.length === 1 ? 'visit' : 'visits'}`,
      `${new Set(rows.map((s) => s.member_user_id)).size} people`,
      `Average ${avgText}`,
      `Busiest ${busiest ? `${formatDate(`${busiest[0]}T12:00:00+05:30`)} (${busiest[1]})` : '–'}`,
    ]
  }, [rows])

  const exportCsv = () =>
    downloadCsv(`visits-${f.from}-to-${f.to}.csv`, [
      ['Name', 'Role', 'Check in', 'Check out', 'Duration', 'Status'],
      ...rows.map((s) => [
        nameOf(s.member_user_id), trainerIds.has(s.member_user_id) ? 'Trainer' : 'Member',
        formatDateTime(s.check_in), s.check_out ? formatDateTime(s.check_out) : '',
        s.check_out ? formatDuration(s.check_in, s.check_out) : 'Inside now',
        s.status === 'MANUALLY_CLOSED' ? 'Auto-closed' : s.check_out ? 'Finished' : 'Inside now',
      ]),
    ])

  return (
    <>
      <Toolbar
        f={f} searchLabel="Search by name" extra={EXTRA} onExport={exportCsv} exportDisabled={rows.length === 0}
        secondary={<><Pick f={f} k="who" label="Who" opts={WHO} def="all" /><Pick f={f} k="status" label="Status" opts={STATUS} def="all" /><Pick f={f} k="sort" label="Sort" opts={SORT} def="newest" /></>}
      />
      {query.data && <p className="mb-3 text-sm text-muted-foreground" aria-live="polite">{summary.join(' · ')}</p>}
      <QueryList query={{ ...query, data: query.data ? rows : undefined } as typeof query} emptyTitle="No visits match" emptyHint="Try a wider date range or clear the filters.">
        {(list) => (
          <ListCard>
            {list.map((s) => {
              const name = nameOf(s.member_user_id)
              return (
                <ListItem
                  key={s.id}
                  avatar={<Avatar name={name} />}
                  who={name}
                  action={trainerIds.has(s.member_user_id) ? 'trainer, visited' : 'visited'}
                  aside={
                    s.check_out ? (
                      <span className="whitespace-nowrap font-dot text-xl leading-none sm:text-2xl">{formatDuration(s.check_in, s.check_out)}</span>
                    ) : (
                      <span className="rounded-full bg-[var(--success)] px-3 py-1 text-xs font-medium text-black">Inside</span>
                    )
                  }
                  date={`${formatDate(s.check_in)} · In ${formatTime(s.check_in)} · Out ${s.check_out ? formatTime(s.check_out) : 'not yet'}`}
                  ago={formatAgo(s.check_in)}
                  content={s.status === 'MANUALLY_CLOSED' ? 'Auto-closed after 12 hours' : undefined}
                />
              )
            })}
          </ListCard>
        )}
      </QueryList>
      <LoadMore shown={query.data?.length ?? 0} limit={limit} max={5000} busy={query.isFetching} onMore={() => setLimit((l) => l + PAGE)} />
    </>
  )
}

const RESULT = [['all', 'All'], ['recorded', 'Recorded'], ['rejected', 'Rejected']] as const
const TYPE = [['all', 'All'], ['in', 'In'], ['out', 'Out']] as const
const LSORT = [['newest', 'Newest'], ['oldest', 'Oldest']] as const
const LEXTRA = ['result', 'type', 'device', 'sort']

function EventLog() {
  const f = useFilters()
  const [limit, setLimit] = useState(PAGE)
  const query = useEventLogRange(f.from, f.to, limit)
  const devices = useDevices()
  const result = f.get('result', RESULT.map((o) => o[0]), 'all')
  const type = f.get('type', TYPE.map((o) => o[0]), 'all')
  const sort = f.get('sort', LSORT.map((o) => o[0]), 'newest')
  const deviceOpts: Opts = [['all', 'All devices'], ...Array.from(new Set((devices.data ?? []).map((d) => d.device_name))).map((n) => [n, n] as const)]
  const device = f.get('device', deviceOpts.map((o) => o[0]), 'all')
  const q = (f.params.get('q') ?? '').toLowerCase()

  const rows = useMemo(() => {
    const list = (query.data ?? []).filter((e) => {
      if (result === 'recorded' && e.processing_status === 'REJECTED') return false
      if (result === 'rejected' && e.processing_status !== 'REJECTED') return false
      if (type === 'in' && e.event_type !== 'ENTRY') return false
      if (type === 'out' && e.event_type !== 'EXIT') return false
      if (device !== 'all' && e.device_name !== device) return false
      if (q && !`${e.member_name ?? ''} ${e.member_email ?? ''} ${e.device_member_identifier}`.toLowerCase().includes(q)) return false
      return true
    })
    return sort === 'oldest' ? list.reverse() : list
  }, [query.data, result, type, device, sort, q])

  const exportCsv = () =>
    downloadCsv(`fingerprint-log-${f.from}-to-${f.to}.csv`, [
      ['Time', 'Name', 'Fingerprint ID', 'Type', 'Result', 'Device', 'Reason'],
      ...rows.map((e) => [
        formatDateTime(e.device_timestamp), e.member_name ?? e.member_email ?? '', e.device_member_identifier,
        e.event_type === 'ENTRY' ? 'In' : 'Out', e.processing_status === 'PROCESSED' ? 'Recorded' : e.processing_status === 'REJECTED' ? 'Rejected' : 'Received',
        e.device_name, e.rejection_reason ? (REASON[e.rejection_reason] ?? e.rejection_reason) : '',
      ]),
    ])

  return (
    <>
      <Toolbar
        f={f} searchLabel="Search name or fingerprint ID" extra={LEXTRA} onExport={exportCsv} exportDisabled={rows.length === 0}
        secondary={<><Pick f={f} k="result" label="Result" opts={RESULT} def="all" /><Pick f={f} k="type" label="Type" opts={TYPE} def="all" /><Pick f={f} k="device" label="Device" opts={deviceOpts} def="all" /><Pick f={f} k="sort" label="Sort" opts={LSORT} def="newest" /></>}
      />
      <QueryList query={{ ...query, data: query.data ? rows : undefined } as typeof query} emptyTitle="No fingerprint events match" emptyHint="Try a wider date range or clear the filters.">
        {(list) => (
          <ListCard>
            {list.map((e) => {
              const name = e.member_name ?? e.member_email ?? `Fingerprint ${e.device_member_identifier}`
              return (
                <ListItem
                  key={e.id}
                  avatar={e.member_name || e.member_email ? <Avatar name={name} /> : <Avatar><Fingerprint size={22} /></Avatar>}
                  who={name}
                  action={e.event_type === 'ENTRY' ? 'tapped in' : 'tapped out'}
                  aside={
                    <span className={`rounded-full px-3 py-1 text-xs font-medium ${e.processing_status === 'REJECTED' ? 'bg-tile-sand text-tile-sand-fg' : 'bg-secondary'}`}>
                      {e.processing_status === 'PROCESSED' ? 'Recorded' : e.processing_status === 'REJECTED' ? 'Rejected' : 'Received'}
                    </span>
                  }
                  date={`${formatDateTime(e.device_timestamp)} · ${e.device_name} · ID ${e.device_member_identifier}`}
                  ago={formatAgo(e.device_timestamp)}
                  content={e.rejection_reason ? (REASON[e.rejection_reason] ?? e.rejection_reason) : undefined}
                />
              )
            })}
          </ListCard>
        )}
      </QueryList>
      <LoadMore shown={query.data?.length ?? 0} limit={limit} max={1000} busy={query.isFetching} onMore={() => setLimit((l) => Math.min(1000, l + PAGE))} />
    </>
  )
}

export default function OwnerAttendancePage() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'expected') as Tab
  // Each tab keeps its own filters, so switching tabs starts clean.
  const setTab = (t: Tab) => setParams(t === 'expected' ? {} : { tab: t }, { replace: true })
  const occupancy = useOccupancy()
  const trainers = useTrainersPresent()

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-4xl font-black">Attendance</h1>
        <Link to="/owner/devices" className="inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10"><Fingerprint size={18} aria-hidden="true" />Fingerprint readers</Link>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:max-w-xl">
        <StatTile label="Inside now" value={String(occupancy.data?.current_occupancy ?? '–')} />
        <StatTile label="Trainers here" value={String(trainers.data ?? '–')} />
      </div>

      <div className="mt-4">
        <FilterTabs label="Attendance views" value={tab} onChange={setTab} tabs={TABS} />
      </div>

      <div className="mt-4">
        {tab === 'expected' && <ForecastPanel />}
        {tab === 'sessions' && <Sessions />}
        {tab === 'log' && <EventLog />}
      </div>
    </>
  )
}
