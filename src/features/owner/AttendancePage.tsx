import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { CaretRight, Clock, Fingerprint, PersonSimpleRun, SignIn, SignOut, UsersThree } from '@phosphor-icons/react'
import { Block, PageHead, Row, RowGroup } from '@/components/kit'
import { Avatar, Pager, usePaged } from '@/components/shared/ListCard'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { DataPagination } from '@/components/shared/DataTable'
import { FilterChips, FilterPick, FilterRow } from '@/components/shared/FilterChips'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { RoleTags } from '@/components/shared/StatusTag'
import { SearchField, STICKY_PAGE, STICKY_PC } from '@/components/shared/SearchField'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { QueryList } from '@/components/shared/QueryState'
import { TableSkeleton } from '@/components/shared/Skeleton'
import { downloadCsv } from '@/lib/csv'
import { formatDateTime, formatDuration } from '@/lib/format'
import { useOccupancy, useTrainersPresent } from '../member/api'
import { PersonSheet } from '@/components/shared/PersonSheet'
import { useDevices, useDirectory, useStaff } from './api'
import { useEventLogRange, useSessionsRange } from './attendance-api'
import { addDays, mondayOf, todayIst } from './ist'
import { useExpectedArrivals } from '../member/api'
import { comingHours, stillComing } from '../member/coming-hours'
import { useComingToday } from '../reception/reception-api'
import { useNow } from '@/lib/useNow'
import { ComingToday } from '../reception/ComingToday'
import { DateRangeInput } from '@/components/shared/DateInput'
import { CalendarButton } from '@/components/shared/CalendarButton'
import { useDayParam } from './use-day'
import { btn, tagCls, type Tone } from '@/components/shared/styles'
import { useWide } from './MemberPanel'
import { roleName } from './StaffPage'
import { TeamAttendance } from './staff/TeamAttendance'
import { BusyHoursTile } from './UtilizationChart'
import { CELL, HEAD_ROW, TABLE_CARD } from './table-parts'

/** Row times are short: "8:15 pm" and "20 Nov" (IST); the full stamp is in the CSV. */
const shortTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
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

type Tab = 'team' | 'expected' | 'sessions' | 'log'
const TABS: { id: Tab; label: string }[] = [
  { id: 'sessions', label: 'Visits' },
  { id: 'team', label: 'Team' },
  { id: 'expected', label: 'Coming' },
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
const choices = (opts: Opts) => opts.map(([value, label]) => ({ value, label }))
/** One filter in view: a list for the longer ones, one-tap pills for the short ones ("all" is simply none picked). */
function Pick({ f, k, label, opts, def, pills }: { f: Filters; k: string; label: string; opts: Opts; def: string; pills?: boolean }) {
  const v = f.get(k, opts.map((o) => o[0]), def)
  const change = (x: string | null) => f.set({ [k]: x === def ? null : x })
  return pills
    ? <FilterChips status={k === 'status' || k === 'result'} value={v === def ? null : v} options={choices(opts.filter((o) => o[0] !== def))} onChange={change} />
    : <FilterPick label={label} value={v} usual={def} options={choices(opts)} onChange={change} />
}

const rangeTitle = (noun: string, kind: RangeKind) => (kind === 'custom' ? noun : `${noun} ${RANGES.find((r) => r.id === kind)!.label.toLowerCase()}`)

/** Over the list: title and count left, search and the export right, and under them every filter in view. */
function Toolbar({ f, title, count, searchLabel, extra, secondary, onExport, exportDisabled }: {
  f: Filters; title: string; count?: number; searchLabel: string; extra: string[]; secondary: React.ReactNode; onExport: () => void; exportDisabled: boolean
}) {
  const active = extra.filter((k) => f.params.get(k)).length + (f.kind === 'week' ? 0 : 1)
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
      <h2 className="mb-2 text-lg font-extrabold max-lg:hidden">{title} <span className="ml-2 tabular-nums text-muted-foreground">{count}</span></h2>
      {/* PC: search, filters and download on one line. */}
      <div className={`max-lg:contents ${STICKY_PC} lg:mb-2 lg:flex lg:flex-wrap lg:items-center lg:gap-2 lg:[&>.kit-filters]:mb-0`}>
      <div className={`${STICKY_PAGE} -mt-2 flex items-center justify-between gap-2 lg:contents`}>
        <SearchField value={text} onChange={setText} label={searchLabel} placeholder="Search" className="min-w-0 max-lg:flex-1 lg:w-60" />
        {!exportDisabled && <span className="lg:order-last lg:ml-auto"><CsvIconAction onClick={onExport} /></span>}
      </div>
      <FilterRow>
        <FilterPick label="Date" value={f.kind} usual="week" options={RANGES.map((r) => ({ value: r.id, label: r.label }))}
          onChange={(id) => f.set({ range: id === 'week' ? null : id, from: id === 'custom' ? f.from : null, to: id === 'custom' ? f.to : null })} />
        {secondary}
        {active > 0 && <button type="button" onClick={() => f.clear([...extra, 'range', 'from', 'to'])} className="h-11 rounded-full px-4 text-base font-bold text-muted-foreground">Clear</button>}
        {f.kind === 'custom' && <DateRangeInput className={`${field} w-full`} from={f.from} to={f.to} onChange={(r) => f.set(r)} />}
      </FilterRow>
      </div>
    </>
  )
}

function LoadMore({ shown, limit, max, onMore, busy }: { shown: number; limit: number; max: number; onMore: () => void; busy: boolean }) {
  if (shown < limit) return null
  if (limit >= max) return <p className="mt-3 text-center text-base text-muted-foreground">Showing the latest {shown}. Narrow the date range to see older ones.</p>
  return <button type="button" onClick={onMore} disabled={busy} className={btn('secondary', 'lg', 'mt-3 w-full lg:mx-auto lg:flex lg:w-fit lg:items-center lg:px-8')}>Load more</button>
}

const WHO = [['all', 'Everyone'], ['member', 'Members'], ['trainer', 'Trainers'], ['desk', 'Receptionists']] as const
const STATUS = [['all', 'Any status'], ['inside', 'Inside now'], ['finished', 'Finished'], ['auto', 'Auto-closed']] as const
const SORT = [['newest', 'Newest'], ['oldest', 'Oldest'], ['longest', 'Longest visit'], ['shortest', 'Shortest visit'], ['name', 'Name A–Z']] as const
const EXTRA = ['who', 'status', 'sort']

function Sessions() {
  const f = useFilters()
  const [limit, setLimit] = useState(PAGE)
  const [person, setPerson] = useState<string | null>(null)
  const wide = useWide()
  const query = useSessionsRange(f.from, f.to, limit)
  const directory = useDirectory()
  const staff = useStaff()
  /** Staff only: anyone not in here is a member. */
  const roles = useMemo(() => {
    const m = new Map<string, string>()
    for (const r of staff.data ?? []) if (r.status === 'ACTIVE') m.set(r.user_id, m.has(r.user_id) ? `${m.get(r.user_id)}, ${roleName(r.role)}` : roleName(r.role))
    return m
  }, [staff.data])
  const who = f.get('who', WHO.map((o) => o[0]), 'all')
  const status = f.get('status', STATUS.map((o) => o[0]), 'all')
  const sort = f.get('sort', SORT.map((o) => o[0]), 'newest')
  const q = (f.params.get('q') ?? '').toLowerCase()
  const nameOf = (id: string) => { const p = directory.data?.get(id); return p?.full_name ?? p?.email ?? 'Member' }

  const pass = (s: { member_user_id: string; check_out: string | null; status: string }) => {
      if (who === 'trainer' && !roles.get(s.member_user_id)?.includes('Trainer')) return false
      if (who === 'desk' && !roles.get(s.member_user_id)?.includes('Receptionist')) return false
      if (who === 'member' && roles.has(s.member_user_id)) return false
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
  }, [query.data, directory.data, roles, who, status, sort, q])

  const exportCsv = () =>
    downloadCsv(`visits-${f.from}-to-${f.to}.csv`, [
      ['Name', 'Role', 'Check in', 'Check out', 'Duration', 'Status'],
      ...rows.map((s) => [
        nameOf(s.member_user_id), roles.get(s.member_user_id) ?? 'Member',
        formatDateTime(s.check_in), s.check_out ? formatDateTime(s.check_out) : '',
        s.check_out ? formatDuration(s.check_in, s.check_out) : 'Inside now',
        s.status === 'MANUALLY_CLOSED' ? 'Auto-closed' : s.check_out ? 'Finished' : 'Inside now',
      ]),
    ])

  return (
    <>
      <Toolbar
        f={f} title={rangeTitle('Visits', f.kind)} count={query.data ? rows.length : undefined} searchLabel="Search by name" extra={EXTRA} onExport={exportCsv} exportDisabled={rows.length === 0}
        secondary={<><Pick f={f} k="who" label="Who" opts={WHO} def="all" /><Pick f={f} k="status" label="Status" opts={STATUS} def="all" pills={wide} /><Pick f={f} k="sort" label="Sort" opts={SORT} def="newest" /></>}
      />
      <PersonSheet userId={person} base="/owner/members" onClose={() => setPerson(null)} />
      <QueryList skeleton={wide ? <TableSkeleton toolbar={false} cols={4} /> : <RowGroup title={rangeTitle('Visits', f.kind)} loading skeletonRows={5} />} query={{ ...query, data: query.data ? rows : undefined } as typeof query} emptyTitle="No visits match" emptyHint="Try a wider date range.">
        {(list) => wide
          ? <VisitsTable list={list} nameOf={nameOf} roleOf={(id) => roles.get(id)} onPerson={setPerson} />
          : <VisitRows list={list} nameOf={nameOf} roleOf={(id) => roles.get(id)} onPerson={setPerson} />}
      </QueryList>
      <LoadMore shown={query.data?.length ?? 0} limit={limit} max={5000} busy={query.isFetching} onMore={() => setLimit((l) => l + PAGE)} />
    </>
  )
}

type Visit = { id: string; member_user_id: string; check_in: string; check_out: string | null; status: string }
type ListProps = { list: Visit[]; nameOf: (id: string) => string; roleOf: (id: string) => string | undefined; onPerson: (id: string) => void }

/** The pill on a visit: still inside, closed by the system, or done. */
const visitState = (s: Visit): { label: string; tone: Tone } =>
  !s.check_out ? { label: 'Inside', tone: 'good' } : s.status === 'MANUALLY_CLOSED' ? { label: 'Auto-closed', tone: 'warn' } : { label: 'Finished', tone: 'neutral' }

/** Entry is green and exit is red, each with its own arrow, so the two never depend on colour alone. */
const WAY = { in: { Icon: SignIn, word: 'In', cls: 'text-[var(--success)]' }, out: { Icon: SignOut, word: 'Out', cls: 'text-[var(--danger)]' } }
function At({ way, time }: { way: keyof typeof WAY; time: string }) {
  const { Icon, word, cls } = WAY[way]
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap font-bold tabular-nums ${cls}`}><Icon size={20} weight="fill" aria-hidden="true" /><span className="sr-only">{word} </span>{time}</span>
}

/** Phones: one row per visit under its day. The pill says how long a finished visit lasted. */
function VisitRows({ list, nameOf, roleOf, onPerson }: ListProps) {
  const paged = usePaged(list)
  // Rows that follow each other on the same day share one heading.
  const days: { day: string; visits: Visit[] }[] = []
  for (const s of paged.rows) {
    const day = shortDay(s.check_in)
    if (days.at(-1)?.day === day) days.at(-1)!.visits.push(s)
    else days.push({ day, visits: [s] })
  }
  return (
    <div className="flex flex-col gap-3">
      {days.map(({ day, visits }) => (
      <RowGroup key={visits[0].id} title={day}>
        {visits.map((s) => {
          const name = nameOf(s.member_user_id)
          const done = s.check_out && s.status !== 'MANUALLY_CLOSED'
          return (
            <Row
              key={s.id}
              onClick={!s.check_out ? () => onPerson(s.member_user_id) : undefined}
              avatar={<Avatar name={name} />}
              title={name}
              line={<span className="flex gap-2"><At way="in" time={done && shortTime(s.check_in).slice(-2) === shortTime(s.check_out!).slice(-2) ? shortTime(s.check_in).slice(0, -3) : shortTime(s.check_in)} />{done && <At way="out" time={shortTime(s.check_out!)} />}</span>}
              status={done ? undefined : visitState(s)}
              menu={done || roleOf(s.member_user_id) ? (
                <span className="shrink-0 pr-1 text-right leading-6">
                  {done && <span className="block text-base font-bold tabular-nums">{formatDuration(s.check_in, s.check_out!).replace(' hr', 'h').replace(' min', 'm')}</span>}
                  {roleOf(s.member_user_id) && <span className="kit-note block text-sm">{roleOf(s.member_user_id)}</span>}
                </span>
              ) : undefined}
            />
          )
        })}
      </RowGroup>
      ))}
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </div>
  )
}

/** Check in, a line with the time inside on it, check out. */
function InOut({ s }: { s: Visit }) {
  const line = <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-foreground/30" />
  return (
    <span className="flex w-full max-w-md items-center gap-2 whitespace-nowrap tabular-nums">
      <span className="w-24"><At way="in" time={shortTime(s.check_in)} /></span>
      {line}
      <span className="text-sm text-muted-foreground">{s.check_out ? formatDuration(s.check_in, s.check_out) : 'so far'}</span>
      {line}
      <span className="flex w-24 justify-end">{!s.check_out ? <span className="font-semibold">now</span> : s.status === 'MANUALLY_CLOSED' ? <span className="text-muted-foreground">No exit</span> : <At way="out" time={shortTime(s.check_out)} />}</span>
    </span>
  )
}

/** PC: the visits as a table. */
function VisitsTable({ list, nameOf, roleOf, onPerson }: ListProps) {
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const at = Math.min(page, Math.max(0, Math.ceil(list.length / size) - 1))
  return (
    <div>
      <div className={TABLE_CARD}>
        <Table className="border-spacing-y-0">
          <caption className="sr-only">Visits</caption>
          <TableHeader>
            <TableRow className={HEAD_ROW}><TableHead className="h-11">Name</TableHead><TableHead className="h-11">Role</TableHead><TableHead className="h-11">Check in and out</TableHead><TableHead className="h-11">Date</TableHead><TableHead className="h-11">Status</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {list.slice(at * size, at * size + size).map((s) => {
              const name = nameOf(s.member_user_id)
              const state = visitState(s)
              const who = (
                <>
                  <Avatar name={name} />
                  <span className="min-w-0"><span className="block truncate font-bold">{name}</span></span>
                </>
              )
              return (
                <TableRow key={s.id}>
                  <TableCell className={CELL}>
                    {s.check_out ? <span className="flex min-w-0 items-center gap-3">{who}</span>
                      : <button type="button" onClick={() => onPerson(s.member_user_id)} className="flex min-h-11 min-w-0 items-center gap-3 text-left">{who}<CaretRight size={16} weight="bold" className="shrink-0 text-muted-foreground" aria-hidden="true" /></button>}
                  </TableCell>
                  <TableCell className={CELL}>{roleOf(s.member_user_id) ? <RoleTags roles={roleOf(s.member_user_id)!} /> : 'Member'}</TableCell>
                  <TableCell className={`${CELL} w-2/5`}><InOut s={s} /></TableCell>
                  <TableCell className={`${CELL} tabular-nums`}>{shortDay(s.check_in)}</TableCell>
                  <TableCell className={CELL}><span className={tagCls(state.tone)}>{state.label}</span></TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <DataPagination page={at} pageSize={size} total={list.length} onPage={setPage} onPageSize={(n) => { setSize(n); setPage(0) }} />
    </div>
  )
}

const RESULT = [['all', 'Any result'], ['recorded', 'Recorded'], ['rejected', 'Refused']] as const
const TYPE = [['all', 'In and out'], ['in', 'In'], ['out', 'Out']] as const
const LSORT = [['newest', 'Newest'], ['oldest', 'Oldest']] as const
const LEXTRA = ['result', 'type', 'device', 'sort']

function EventLog() {
  const f = useFilters()
  const [limit, setLimit] = useState(PAGE)
  const wide = useWide()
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
        f={f} title={rangeTitle('Taps', f.kind)} count={query.data ? rows.length : undefined} searchLabel="Search name or fingerprint ID" extra={LEXTRA} onExport={exportCsv} exportDisabled={rows.length === 0}
        secondary={<>{deviceOpts.length > 2 && <Pick f={f} k="device" label="Device" opts={deviceOpts} def="all" />}{wide && <Pick f={f} k="sort" label="Sort" opts={LSORT} def="newest" />}<Pick f={f} k="result" label="Result" opts={RESULT} def="all" pills={wide} /><Pick f={f} k="type" label="Type" opts={TYPE} def="all" pills={wide} /></>}
      />
      <QueryList skeleton={wide ? <TableSkeleton toolbar={false} cols={4} /> : <RowGroup title={rangeTitle('Taps', f.kind)} loading skeletonRows={5} />} query={{ ...query, data: query.data ? rows : undefined } as typeof query} emptyTitle="No fingerprint events match" emptyHint="Try a wider date range.">
        {(list) => wide ? <TapsTable list={list} /> : <TapRows title={rangeTitle('Taps', f.kind)} list={list} />}
      </QueryList>
      <LoadMore shown={query.data?.length ?? 0} limit={limit} max={1000} busy={query.isFetching} onMore={() => setLimit((l) => Math.min(1000, l + PAGE))} />
    </>
  )
}

type Tap = NonNullable<ReturnType<typeof useEventLogRange>['data']>[number]

const tapName = (e: Tap) => e.member_name ?? e.member_email ?? `Fingerprint ${e.device_member_identifier}`
const tapFace = (e: Tap) => (e.member_name || e.member_email ? <Avatar name={tapName(e)} /> : <Fingerprint size={28} weight="fill" aria-hidden="true" className="w-11 shrink-0" />)
const tapWay = (e: Tap) => (e.event_type === 'ENTRY' ? 'In' : 'Out')
const tapWhy = (e: Tap) => (e.rejection_reason ? (REASON[e.rejection_reason] ?? e.rejection_reason) : `${e.device_name}, ID ${e.device_member_identifier}`)
const tapState = (e: Tap): { label: string; tone: Tone } => (e.processing_status === 'REJECTED' ? { label: 'Refused', tone: 'warn' } : { label: tapWay(e), tone: e.event_type === 'ENTRY' ? 'good' : 'bad' })

function TapRows({ title, list }: { title: string; list: Tap[] }) {
  const paged = usePaged(list)
  return (
    <>
      <RowGroup title={title} count={list.length}>
        {paged.rows.map((e) => (
          <Row
            key={e.id}
            avatar={tapFace(e)}
            title={tapName(e)}
            // A refusal says why in full; it may take a second line.
            line={<span className={e.processing_status === 'REJECTED' ? 'block whitespace-normal' : undefined}>{`${shortDay(e.device_timestamp)}, ${shortTime(e.device_timestamp)}${e.processing_status === 'REJECTED' ? `. ${tapWhy(e)}` : ''}`}</span>}
            status={tapState(e)}
          />
        ))}
      </RowGroup>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </>
  )
}

function TapsTable({ list }: { list: Tap[] }) {
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const at = Math.min(page, Math.max(0, Math.ceil(list.length / size) - 1))
  return (
    <div>
      <div className={TABLE_CARD}>
        <Table className="border-spacing-y-0">
          <caption className="sr-only">Fingerprint taps</caption>
          <TableHeader>
            <TableRow className={HEAD_ROW}><TableHead className="h-11">Person</TableHead><TableHead className="h-11">Time</TableHead><TableHead className="h-11">Reader or reason</TableHead><TableHead className="h-11">Status</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {list.slice(at * size, at * size + size).map((e) => (
              <TableRow key={e.id}>
                <TableCell className={CELL}><span className="flex min-w-0 items-center gap-3">{tapFace(e)}<span className="min-w-0 truncate font-bold">{tapName(e)}</span></span></TableCell>
                <TableCell className={`${CELL} whitespace-nowrap tabular-nums`}>{shortTime(e.device_timestamp)}, {shortDay(e.device_timestamp)}</TableCell>
                <TableCell className={`${CELL} whitespace-normal`}>{tapWhy(e)}</TableCell>
                <TableCell className={CELL}><span className={tagCls(tapState(e).tone)}>{tapState(e).label}</span></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <DataPagination page={at} pageSize={size} total={list.length} onPage={setPage} onPageSize={(n) => { setSize(n); setPage(0) }} />
    </div>
  )
}

/** Today in four tiles, on a PC back to back with the busy hours. Each tile opens its own list below. */
function Today({ onOpen }: { onOpen: (tab: Tab, status?: string) => void }) {
  const wide = useWide()
  const occupancy = useOccupancy()
  const trainers = useTrainersPresent()
  const today = todayIst()
  const sessions = useSessionsRange(today, today, PAGE)
  const staff = useStaff()
  const team = new Set((staff.data ?? []).filter((r) => r.role !== 'OWNER' && r.status === 'ACTIVE').map((r) => r.user_id))
  const came = new Set((sessions.data ?? []).filter((s) => team.has(s.member_user_id)).map((s) => s.member_user_id)).size
  const n = trainers.data
  return (
    <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      <Block tone="orange" icon={UsersThree} label="Inside now" loading={occupancy.isPending} figure={String(occupancy.data?.current_occupancy ?? '–')}
        note={n == null ? undefined : `${n} ${n === 1 ? 'trainer' : 'trainers'} here`} onOpen={() => onOpen('sessions', 'inside')} />
      <Block tone="lilac" icon={Fingerprint} label="Visits today" loading={sessions.isPending} figure={sessions.data ? String(sessions.data.length) : '–'}
        note={sessions.isLoadingError ? 'Couldn’t load' : sessions.data?.length ? `Last at ${shortTime(sessions.data[0].check_in)}` : 'Nobody yet'} onOpen={() => onOpen('sessions')} />
      {wide && <BusyHoursTile page className="col-span-2 row-span-2" />}
      <ComingTile onOpen={() => onOpen('expected')} />
      <Block tone="pink" icon={PersonSimpleRun} label="Team in" loading={sessions.isPending || staff.isPending} figure={sessions.data && staff.data ? String(came) : '–'} unit={`/ ${team.size}`}
        note={sessions.isLoadingError || staff.isLoadingError ? 'Couldn’t load' : 'Came in today'} onOpen={() => onOpen('team')} />
    </div>
  )
}

/** How many are still to come today and the hour most of them picked. Opens the list of names. */
function ComingTile({ onOpen }: { onOpen: () => void }) {
  const { data, isPending, isLoadingError: isError } = useExpectedArrivals()
  const now = useNow()
  const yoga = (useComingToday().data ?? []).filter((v) => !v.expected_at && stillComing(v.expected_at, now)).length
  const { total, note } = comingHours(data ?? [], now, yoga)
  return (
    <Block
      tone="yellow"
      icon={Clock}
      label="Coming"
      loading={isPending}
      figure={data ? String(total) : '–'}
      note={isError ? 'Couldn’t load' : note}
      onOpen={onOpen}
    />
  )
}

export default function OwnerAttendancePage() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'sessions') as Tab
  // Each tab keeps its own filters, so switching tabs starts clean.
  const setTab = (t: Tab) => setParams(t === 'sessions' ? {} : { tab: t }, { replace: true })
  const list = useRef<HTMLDivElement>(null)
  // A tile fills the list under it and brings it into view; on a phone it would otherwise change out of sight.
  const open = (t: Tab, status?: string) => {
    setParams({ ...(t !== 'sessions' && { tab: t }), ...(t === 'sessions' && { range: 'today' }), ...(status && { status }) }, { replace: true })
    list.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  const day = useDayParam()

  return (
    <>
      <PageHead title="Attendance" calendar={tab === 'team' ? <CalendarButton label="Pick another day" value={day.date} max={day.today} onPick={day.setDate} /> : undefined} />
      <Today onOpen={open} />
      <div ref={list} className="scroll-mt-4"><FilterTabs label="Attendance views" value={tab} onChange={setTab} tabs={TABS} /></div>

      <div className="mt-4">
        {tab === 'team' && <TeamAttendance />}
        {tab === 'expected' && <ComingToday base="/owner" />}
        {tab === 'sessions' && <Sessions />}
        {tab === 'log' && <EventLog />}
      </div>
    </>
  )
}
