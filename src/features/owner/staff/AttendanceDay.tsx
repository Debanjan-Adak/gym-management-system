import { NoValue } from '@/components/shared/NoValue'
import { DownloadSimple, Plus } from '@phosphor-icons/react'
import type { UseQueryResult } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { DataPagination } from '@/components/shared/DataTable'
import { DateNav } from '@/components/shared/DateNav'
import { Dropdown } from '@/components/shared/Dropdown'
import { FilterChips, FilterRow } from '@/components/shared/FilterChips'
import { Avatar, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { RoleTags } from '@/components/shared/StatusTag'
import { SearchField, STICKY_PAGE, STICKY_PC } from '@/components/shared/SearchField'
import { btn } from '@/components/shared/styles'
import { Block, Row, RowGroup } from '@/components/kit'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { downloadCsv } from '@/lib/csv'
import { shortTime } from '@/lib/short'
import { addDays, todayIst } from '../ist'
import { CELL, HEAD_ROW, TABLE_CARD, Tick } from '../table-parts'
import { scansByDay, useStaffScans, type StaffDay } from '../staff-api'
import { useTeamDay } from './api'
import { hm, judgeDay, type Judged } from './day'

type Person = { user_id: string; name: string; email: string | null; phone: string | null; roles: string }
type Row = Person & { day: StaffDay | undefined; j: Judged }

const FILTERS = [
  { value: 'all', label: 'Everyone' },
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'late', label: 'Late' },
  { value: 'inside', label: 'Inside' },
] as const
type Filter = (typeof FILTERS)[number]['value']
const PASS: Record<Filter, (j: Judged) => boolean> = {
  all: () => true, present: (j) => j.present, absent: (j) => j.absent, late: (j) => j.late, inside: (j) => j.label === 'Inside',
}

const dayName = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })

/** A clock time; late or early ones take the warning colour and say so to screen readers. */
function Time({ iso, flag }: { iso: string | null; flag?: string }) {
  return (
    <span className={`whitespace-nowrap ${flag ? 'font-bold text-[var(--warning)]' : ''}`}>
      {iso ? shortTime(iso) : <NoValue />}
      {flag && <span className="sr-only"> ({flag})</span>}
    </span>
  )
}

function InOut({ j }: { j: Judged }) {
  const dot = <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[var(--border-strong)]" />
  const line = <span aria-hidden="true" className="h-px w-3 shrink-0 bg-[var(--border-strong)] xl:w-8" />
  if (!j.in) return <span className="text-muted-foreground"><NoValue /></span>
  return (
    <span className="flex items-center gap-2">
      <Time iso={j.in} flag={j.late ? 'late' : undefined} />
      <span className="flex items-center">{dot}{line}</span>
      <span className="whitespace-nowrap text-sm text-muted-foreground">{j.worked ? hm(j.worked) : <NoValue />}</span>
      <span className="flex items-center">{line}{dot}</span>
      <Time iso={j.out} flag={j.early ? 'left early' : undefined} />
    </span>
  )
}

/** One day of the whole team: four counts, then a table on PC and rows on phones. */
export function AttendanceDay({ people, tiles = true, onAdd, onCorrect }: {
  people: Person[]
  /** Off where the page already has tiles of its own: the counts then sit on the filter pills. */
  tiles?: boolean
  /** Only trainers can be added in the app; leave out where adding makes no sense. */
  onAdd?: () => void
  onCorrect: (userId: string, day: StaffDay) => void
}) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const today = todayIst()
  const raw = params.get('day')
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) && raw <= today ? raw : today
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [role, setRole] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const setDate = (d: string) => {
    setPicked(new Set())
    setPage(0)
    setParams((p) => { p.set('day', d); return p }, { replace: true })
  }

  const days = useTeamDay(date)
  const scans = useStaffScans(people.map((x) => x.user_id), `${date.slice(0, 7)}-01`)
  const dayOf = new Map((days.data ?? []).map((d) => [d.user_id, d]))
  const scansOf = new Map(scansByDay(scans.data ?? []).filter((g) => g.date === date).map((g) => [g.user_id, g.scans]))
  const all: Row[] = people.map((x) => ({ ...x, day: dayOf.get(x.user_id), j: judgeDay(dayOf.get(x.user_id), scansOf.get(x.user_id) ?? [], date === today) }))
  const roleNames = [...new Set(people.flatMap((x) => x.roles.split(', ')))].filter(Boolean)
  const needle = q.trim().toLowerCase()
  const rows = all.filter((r) => PASS[filter](r.j) && (!role || r.roles.split(', ').includes(role)) && `${r.name} ${r.email ?? ''} ${r.phone ?? ''} ${r.roles}`.toLowerCase().includes(needle))
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1))
  const chosen = rows.filter((r) => picked.has(r.user_id))
  const loading = days.isPending || scans.isPending
  const failed = days.isError || scans.isError
  const count = (f: Filter) => (failed ? '–' : String(all.filter((r) => PASS[f](r.j)).length))

  const pickFilter = (f: Filter) => { setFilter(f); setPage(0) }
  const toggle = (id: string, on: boolean) => setPicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n })
  const exportCsv = () =>
    downloadCsv(`staff-attendance-${date}.csv`, [
      ['Name', 'Email', 'Role', 'Date', 'Clock in', 'Clock out', 'Hours worked', 'Overtime', 'Status'],
      ...chosen.map(({ name, email, roles, j }) => [
        name, email, roles, date, j.in ? shortTime(j.in) : '', j.out ? shortTime(j.out) : '',
        j.worked ? hm(j.worked) : '', j.overtime ? hm(j.overtime) : '', j.label,
      ]),
    ])

  return (
    <>
      {tiles && <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Block tone="orange" label="Total staff" figure={String(people.length)} fit="000" onOpen={() => pickFilter('all')} />
        <Block tone="lilac" label="Present" figure={count('present')} fit="000" loading={loading} onOpen={() => pickFilter('present')} />
        <Block tone="pink" label="Absent" figure={count('absent')} fit="000" loading={loading} onOpen={() => pickFilter('absent')} />
        <Block tone="yellow" label="Late" figure={count('late')} fit="000" loading={loading} onOpen={() => pickFilter('late')} />
      </div>}

      <div className={`max-lg:contents ${STICKY_PC} lg:mb-2 lg:flex lg:flex-wrap lg:items-center lg:gap-2`}>
        <div className={`${STICKY_PAGE} -mt-2 lg:contents ${people.length > 7 ? '' : 'max-lg:hidden'}`}>
          <SearchField value={q} onChange={(v) => { setQ(v); setPage(0) }} label="Search staff" className="min-w-0 lg:w-64" />
        </div>
        <div className="flex max-lg:mb-4 lg:contents">
          <DateNav unit="day" label={dayName(date)} onPrev={() => setDate(addDays(date, -1))} onNext={() => setDate(addDays(date, 1))} canNext={date < today} className="!ml-0"
            pick={{ value: date, max: today, onPick: setDate }} />
        </div>
        {/* On a phone the tiles above filter the list and the page's own + adds a trainer. */}
        <div className="ml-auto flex flex-wrap items-center gap-2 max-lg:hidden">
          {tiles && <Dropdown label="Filter" value={filter} options={[...FILTERS]} onChange={pickFilter} />}
          {onAdd && <button type="button" onClick={onAdd} className={btn('primary', 'lg')}><Plus weight="bold" aria-hidden="true" />Add trainer</button>}
        </div>
      </div>
      {!tiles && (
        <FilterRow>
          {roleNames.length > 1 && <FilterChips value={role} onChange={(v) => { setRole(v); setPage(0) }} options={roleNames.map((r) => ({ value: r, label: r === 'Trainer' ? 'Trainers' : 'Receptionists' }))} />}
          <FilterChips status value={filter === 'all' ? null : filter} onChange={(v) => pickFilter(v ?? 'all')}
            options={FILTERS.slice(1).map((o) => ({ ...o, count: loading || failed ? undefined : all.filter((r) => PASS[o.value](r.j)).length }))} />
        </FilterRow>
      )}
      {chosen.length > 0 && (
        <div className="mb-4 flex items-center gap-3 max-lg:hidden">
          <p className="mr-auto text-base font-bold tabular-nums" aria-live="polite">{chosen.length} selected</p>
          <button type="button" onClick={exportCsv} className={btn('secondary', 'md')}><DownloadSimple weight="bold" aria-hidden="true" />Download CSV</button>
          <button type="button" onClick={() => setPicked(new Set())} className={btn('quiet', 'md')}>Clear</button>
        </div>
      )}

      <QueryList query={{ ...days, isPending: loading, isError: failed, data: loading || failed ? undefined : rows, refetch: () => { void scans.refetch(); return days.refetch() } } as unknown as UseQueryResult<Row[]>} emptyTitle="Nobody matches">
        {() => (
          <>
            <div className="hidden lg:block">
              <div className={TABLE_CARD}>
                <Table className="border-spacing-y-0">
                  <caption className="sr-only">Staff attendance, {dayName(date)}</caption>
                  <TableHeader>
                    <TableRow className={HEAD_ROW}>
                      <TableHead className="w-11 px-2"><Tick label={`Select all ${rows.length}`} checked={chosen.length === rows.length && rows.length > 0} mixed={chosen.length > 0 && chosen.length < rows.length}
                        onChange={(on) => setPicked(new Set(on ? rows.map((r) => r.user_id) : []))} /></TableHead>
                      <TableHead>Employee name</TableHead><TableHead>Role</TableHead><TableHead>Clock-in &amp; Out</TableHead><TableHead>Overtime</TableHead><TableHead>Status</TableHead><TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.slice(at * size, at * size + size).map((r) => (
                      <TableRow key={r.user_id} data-state={picked.has(r.user_id) ? 'selected' : undefined}>
                        <TableCell className={`${CELL} w-11 px-2`}><Tick label={`Select ${r.name}`} checked={picked.has(r.user_id)} onChange={(on) => toggle(r.user_id, on)} /></TableCell>
                        <TableCell className={CELL}>
                          <span className="flex min-w-0 items-center gap-3">
                            <Avatar name={r.name} />
                            <span className="min-w-0 max-w-48">
                              <span className="block truncate font-bold">{r.name}</span>
                              <span className="block truncate text-sm text-muted-foreground">{r.email ?? r.phone}</span>
                            </span>
                          </span>
                        </TableCell>
                        <TableCell className={CELL}><RoleTags roles={r.roles} /></TableCell>
                        <TableCell className={CELL}><InOut j={r.j} /></TableCell>
                        <TableCell className={`${CELL} whitespace-nowrap`}>{r.j.overtime ? hm(r.j.overtime) : <NoValue />}</TableCell>
                        <TableCell className={CELL}><RowTag tone={r.j.tone}>{r.j.label}</RowTag></TableCell>
                        <TableCell className={CELL}>
                          <RowMenu label={`Actions for ${r.name}`}>
                            {(close) => (
                              <>
                                <MenuItem onClick={() => { close(); void navigate(`/owner/team/${r.user_id}`) }}>Open profile</MenuItem>
                                {r.day && r.day.state !== 'OFF' && r.day.state !== 'UPCOMING' && <MenuItem onClick={() => { close(); onCorrect(r.user_id, r.day!) }}>Correct this day</MenuItem>}
                              </>
                            )}
                          </RowMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <DataPagination page={at} pageSize={size} total={rows.length} onPage={setPage} onPageSize={(n) => { setSize(n); setPage(0) }} />
            </div>
            <RowGroup title={filter === 'all' ? 'Attendance' : FILTERS.find((x) => x.value === filter)!.label} count={rows.length} className="lg:hidden">
              {rows.map((r) => (
                <Row
                  key={r.user_id}
                  to={`/owner/team/${r.user_id}`}
                  avatar={<Avatar name={r.name} />}
                  title={r.name}
                  status={{ label: r.j.label, tone: r.j.tone }}
                  line={<>{r.roles}{r.j.in && <>, <Time iso={r.j.in} flag={r.j.late ? 'late' : undefined} /></>}</>}
                />
              ))}
            </RowGroup>
          </>
        )}
      </QueryList>
    </>
  )
}
