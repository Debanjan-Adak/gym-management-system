import { CsvButton } from '@/components/shared/ListToolbar'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Fingerprint } from '@phosphor-icons/react'
import { Amount, Avatar, CompactRow, ListCard, RowTag, StatStrip } from '@/components/shared/ListCard'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { DataPagination, DataToolbar } from '@/components/shared/DataTable'
import { Dropdown } from '@/components/shared/Dropdown'
import { TABLE_FRAME } from '@/components/shared/StatusTag'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { QueryList } from '@/components/shared/QueryState'
import { downloadCsv } from '@/lib/csv'
import { formatDateTime, formatDuration } from '@/lib/format'
import { useOccupancy, useTrainersPresent } from '../member/api'
import { PersonSheet } from '@/components/shared/PersonSheet'
import { useDevices, useDirectory, useStaff } from './api'
import { useEventLogRange, useSessionsRange } from './attendance-api'
import { addDays, mondayOf, todayIst } from './ist'
import { ForecastPanel } from './ForecastPanel'
import { DateRangeInput } from '@/components/shared/DateInput'
import { btn } from '@/components/shared/styles'

/** Row times are short: "8:15 pm" and "20 Nov" (IST); the full stamp is in the CSV. */
const shortTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
/** "3:00 – 4:15 pm" (am/pm once when both match), or "3:00 pm – now". */
const timeRange = (from: string, to: string | null) => {
  const a = shortTime(from)
  if (!to) return `${a} – now`
  const b = shortTime(to)
  const ma = a.slice(-2), mb = b.slice(-2)
  return ma === mb ? `${a.slice(0, -3)} – ${b}` : `${a} – ${b}`
}
const shortDay = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })

const REASON: Record<string, string> = {
  unknown_member_identifier: 'Fingerprint not linked to a member',
  already_inside: 'Already checked in',
  no_active_session: 'Exit with no check-in',
  exit_before_entry: 'Exit time before check-in',
  too_soon: 'Second tap within 10 seconds, ignored',
  not_an_active_member_or_trainer: 'Person is not an active member or trainer',
  membership_expired: 'Membership expired, door stayed shut',
  membership_frozen: 'Membership frozen, door stayed shut',
  yoga_weekends_only: 'Yoga plan: Saturday and Sunday only',
  no_yoga_class_left: 'Sunday is yoga only and no free yoga class is left',
  already_visited_today: 'Already came in today',
}

type Tab = 'expected' | 'sessions' | 'log'
const TABS: { id: Tab; label: string }[] = [
  { id: 'expected', label: 'Coming' },
  { id: 'sessions', label: 'Visits' },
  { id: 'log', label: 'Taps' },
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
const field = 'h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-4 text-base text-foreground'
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

type Opts = readonly (readonly [string, string])[]
function Pick({ f, k, label, opts, def }: { f: Filters; k: string; label: string; opts: Opts; def: string }) {
  const v = f.get(k, opts.map((o) => o[0]), def)
  return <Dropdown label={label} value={v} onChange={(id) => f.set({ [k]: id === def ? null : id })} options={opts.map(([value, l]) => ({ value, label: l }))} />
}

/** The shared table toolbar: search left, the date range and the other filters as dropdowns, the export on the right. */
function Toolbar({ f, searchLabel, extra, secondary, onExport, exportDisabled }: {
  f: Filters; searchLabel: string; extra: string[]; secondary: React.ReactNode; onExport: () => void; exportDisabled: boolean
}) {
  const active = extra.filter((k) => f.params.get(k)).length
  const urlQ = f.params.get('q') ?? ''
  const [text, setText] = useState(urlQ)
  // Wait for a pause in typing before filtering.
  useEffect(() => {
    const t = setTimeout(() => f.set({ q: text.trim() || null }), 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text])
  return (
    <>
      <DataToolbar
        search={text}
        onSearch={setText}
        placeholder={searchLabel}
        status={{ label: 'Date', value: f.kind, onChange: (id) => f.set({ range: id === 'week' ? null : id, from: id === 'custom' ? f.from : null, to: id === 'custom' ? f.to : null }), options: RANGES.map((r) => ({ value: r.id, label: r.label })) }}
        filters={<>{secondary}{active > 0 && <button type="button" onClick={() => f.clear(extra)} className={btn('quiet', 'sm')}>Clear</button>}</>}
        action={exportDisabled ? undefined : <CsvButton onClick={onExport} />}
      />
      {f.kind === 'custom' && (
        <div className="mb-3 flex"><DateRangeInput className={`${field} w-full sm:w-72`} from={f.from} to={f.to} onChange={(r) => f.set(r)} /></div>
      )}
    </>
  )
}

function LoadMore({ shown, limit, max, onMore, busy }: { shown: number; limit: number; max: number; onMore: () => void; busy: boolean }) {
  if (shown < limit) return null
  if (limit >= max) return <p className="mt-3 text-center text-sm text-muted-foreground">Showing the latest {shown}. Narrow the date range to see older ones.</p>
  return <button type="button" onClick={onMore} disabled={busy} className={btn('secondary', 'lg', 'mt-3 w-full lg:mx-auto lg:flex lg:w-fit lg:items-center lg:px-8')}>Load more</button>
}

const WHO = [['all', 'Everyone'], ['member', 'Members'], ['trainer', 'Trainers']] as const
const STATUS = [['all', 'All'], ['inside', 'Inside now'], ['finished', 'Finished'], ['auto', 'Auto-closed']] as const
const SORT = [['newest', 'Newest'], ['oldest', 'Oldest'], ['longest', 'Longest visit'], ['shortest', 'Shortest visit'], ['name', 'Name A–Z']] as const
const EXTRA = ['who', 'status', 'sort']

function Sessions() {
  const f = useFilters()
  const [limit, setLimit] = useState(PAGE)
  const [person, setPerson] = useState<string | null>(null)
  const query = useSessionsRange(f.from, f.to, limit)
  const directory = useDirectory()
  const staff = useStaff()
  const trainerIds = useMemo(() => new Set((staff.data ?? []).filter((r) => r.role === 'TRAINER' && r.status === 'ACTIVE').map((r) => r.user_id)), [staff.data])
  const who = f.get('who', WHO.map((o) => o[0]), 'all')
  const status = f.get('status', STATUS.map((o) => o[0]), 'all')
  const sort = f.get('sort', SORT.map((o) => o[0]), 'newest')
  const q = (f.params.get('q') ?? '').toLowerCase()
  const nameOf = (id: string) => { const p = directory.data?.get(id); return p?.full_name ?? p?.email ?? 'Member' }

  const pass = (s: { member_user_id: string; check_out: string | null; status: string }) => {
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
  }

  const rows = useMemo(() => {
    const ms = (s: { check_in: string; check_out: string | null }) => (s.check_out ? new Date(s.check_out).getTime() - new Date(s.check_in).getTime() : -1)
    const list = (query.data ?? []).filter(pass)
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
      <QueryList query={{ ...query, data: query.data ? rows : undefined } as typeof query} emptyTitle="No visits match" emptyHint="Try a wider date range or clear the filters.">
        {(list) => (
          <>
          <PersonSheet userId={person} base="/owner/members" onClose={() => setPerson(null)} />
          <VisitsTable list={list} nameOf={nameOf} isTrainer={(id) => trainerIds.has(id)} onPerson={setPerson} />
          <ListCard className="lg:hidden">
            {list.map((s) => {
              const name = nameOf(s.member_user_id)
              return (
                <CompactRow
                  key={s.id}
                  onSelect={!s.check_out ? () => setPerson(s.member_user_id) : undefined}
                  avatar={<Avatar name={name} />}
                  title={name}
                  tag={!s.check_out ? <RowTag tone="good">Inside</RowTag> : s.status === 'MANUALLY_CLOSED' ? <RowTag tone="warn">Auto-closed</RowTag> : trainerIds.has(s.member_user_id) ? <RowTag>Trainer</RowTag> : undefined}
                  meta={`${timeRange(s.check_in, s.check_out)} · ${shortDay(s.check_in)}`}
                  value={s.check_out ? <Amount value={formatDuration(s.check_in, s.check_out)} /> : undefined}
                />
              )
            })}
          </ListCard>
          </>
        )}
      </QueryList>
      <LoadMore shown={query.data?.length ?? 0} limit={limit} max={5000} busy={query.isFetching} onMore={() => setLimit((l) => l + PAGE)} />
    </>
  )
}

type Visit = { id: string; member_user_id: string; check_in: string; check_out: string | null; status: string }

/** PC only: the visits as a table (member, in, out, length, status). Phones keep the row list above. */
function VisitsTable({ list, nameOf, isTrainer, onPerson }: { list: Visit[]; nameOf: (id: string) => string; isTrainer: (id: string) => boolean; onPerson: (id: string) => void }) {
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const paged = { rows: list.slice(page * size, page * size + size) }
  return (
    <div className="hidden lg:block">
      <div className={TABLE_FRAME}>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent"><TableHead>Member</TableHead><TableHead>Check-in</TableHead><TableHead>Check-out</TableHead><TableHead>Time inside</TableHead><TableHead>Status</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {paged.rows.map((s) => {
              const name = nameOf(s.member_user_id)
              return (
                <TableRow key={s.id} className="tabular-nums">
                  <TableCell>
                    <span className="flex min-w-0 items-center gap-3">
                      <Avatar name={name} />
                      {s.check_out ? <span className="min-w-0 truncate font-bold">{name}</span>
                        : <button type="button" onClick={() => onPerson(s.member_user_id)} className="min-h-11 min-w-0 truncate text-left font-bold underline decoration-dotted underline-offset-4">{name}</button>}
                      {isTrainer(s.member_user_id) && <RowTag>Trainer</RowTag>}
                    </span>
                  </TableCell>
                  <TableCell>{shortTime(s.check_in)} · {shortDay(s.check_in)}</TableCell>
                  <TableCell className="text-muted-foreground">{s.check_out ? shortTime(s.check_out) : '–'}</TableCell>
                  <TableCell>{s.check_out ? formatDuration(s.check_in, s.check_out) : '–'}</TableCell>
                  <TableCell>{!s.check_out ? <RowTag tone="good">Inside</RowTag> : s.status === 'MANUALLY_CLOSED' ? <RowTag tone="warn">Auto-closed</RowTag> : <RowTag>Finished</RowTag>}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <DataPagination page={Math.min(page, Math.max(0, Math.ceil(list.length / size) - 1))} pageSize={size} total={list.length} onPage={setPage} onPageSize={(n) => { setSize(n); setPage(0) }} />
    </div>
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
                <CompactRow
                  key={e.id}
                  avatar={e.member_name || e.member_email ? <Avatar name={name} /> : <Avatar><Fingerprint size={22} /></Avatar>}
                  title={name}
                  tag={e.processing_status === 'REJECTED' ? <RowTag tone="warn">Refused</RowTag> : undefined}
                  meta={`${e.event_type === 'ENTRY' ? 'In' : 'Out'} ${shortTime(e.device_timestamp)}, ${shortDay(e.device_timestamp)} · ${e.rejection_reason ? (REASON[e.rejection_reason] ?? e.rejection_reason) : `${e.device_name} · ID ${e.device_member_identifier}`}`}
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
      <div>
        <h1 className="text-4xl font-black">Attendance</h1>
      </div>
      <div className="mt-4 lg:max-w-md">
        <StatStrip items={[{ label: 'Inside now', value: occupancy.data?.current_occupancy ?? '–', loading: occupancy.isPending }, { label: 'Trainers here', value: trainers.data ?? '–', loading: trainers.isPending }]} />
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
