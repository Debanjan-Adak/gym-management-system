import type { UseQueryResult } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { DataPagination } from '@/components/shared/DataTable'
import { DateNav } from '@/components/shared/DateNav'
import { Dropdown } from '@/components/shared/Dropdown'
import { Avatar, CompactRow, ListCard, RowTag, StatStrip } from '@/components/shared/ListCard'
import { AddAction, CsvButton } from '@/components/shared/ListToolbar'
import { QueryList } from '@/components/shared/QueryState'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { SearchField } from '@/components/shared/SearchField'
import { TABLE_FRAME } from '@/components/shared/StatusTag'
import { Checkbox } from '@/components/ui/checkbox'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { downloadCsv } from '@/lib/csv'
import { shortTime } from '@/lib/short'
import { addDays, todayIst } from '../ist'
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

const TICK = 'size-6 rounded-full after:-inset-3'
const dayName = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })

/** A clock time; late or early ones take the warning colour and say so to screen readers. */
function Time({ iso, flag }: { iso: string | null; flag?: string }) {
  return (
    <span className={`whitespace-nowrap ${flag ? 'font-bold text-[var(--warning)]' : ''}`}>
      {iso ? shortTime(iso) : '–'}
      {flag && <span className="sr-only"> ({flag})</span>}
    </span>
  )
}

function InOut({ j }: { j: Judged }) {
  const dot = <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[var(--border-strong)]" />
  const line = <span aria-hidden="true" className="h-px w-3 shrink-0 bg-[var(--border-strong)] xl:w-8" />
  if (!j.in) return <span className="text-muted-foreground">–</span>
  return (
    <span className="flex items-center gap-2">
      <Time iso={j.in} flag={j.late ? 'late' : undefined} />
      <span className="flex items-center">{dot}{line}</span>
      <span className="whitespace-nowrap text-sm text-muted-foreground">{j.worked ? hm(j.worked) : '–'}</span>
      <span className="flex items-center">{line}{dot}</span>
      <Time iso={j.out} flag={j.early ? 'left early' : undefined} />
    </span>
  )
}

/** One day of the whole team: four counts, then a table on PC and compact rows on phones. */
export function AttendanceDay({ people, onAdd, onCorrect }: {
  people: Person[]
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
  const needle = q.trim().toLowerCase()
  const rows = all.filter((r) => PASS[filter](r.j) && `${r.name} ${r.email ?? ''}`.toLowerCase().includes(needle))
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1))
  const chosen = rows.filter((r) => picked.has(r.user_id))
  const loading = days.isPending || scans.isPending
  const failed = days.isError || scans.isError
  const count = (f: Filter) => (failed ? '–' : String(all.filter((r) => PASS[f](r.j)).length))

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
      <StatStrip items={[
        { label: 'Total staff', value: String(people.length) },
        { label: 'Present', value: count('present'), loading },
        { label: 'Absent', value: count('absent'), loading },
        { label: 'Late', value: count('late'), loading },
      ]} />

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <DateNav unit="day" label={dayName(date)} onPrev={() => setDate(addDays(date, -1))} onNext={() => setDate(addDays(date, 1))} canNext={date < today} className="!ml-0"
          pick={{ value: date, max: today, onPick: setDate }} />
        <div className="ml-auto flex flex-wrap items-center gap-3 max-lg:w-full">
          <SearchField value={q} onChange={(v) => { setQ(v); setPage(0) }} label="Search staff" className="w-full lg:w-64" />
          <Dropdown label="Filter" value={filter} options={[...FILTERS]} onChange={(v) => { setFilter(v); setPage(0) }} />
          {chosen.length > 0 && <span className="flex items-center gap-2 max-lg:hidden"><span className="text-sm text-muted-foreground" aria-live="polite">{chosen.length} selected</span><CsvButton onClick={exportCsv} /></span>}
          {onAdd && <AddAction label="Add a trainer" text="Add trainer" onClick={onAdd} />}
        </div>
      </div>

      <QueryList query={{ ...days, isPending: loading, isError: failed, data: loading || failed ? undefined : rows, refetch: () => { void scans.refetch(); return days.refetch() } } as unknown as UseQueryResult<Row[]>} emptyTitle="Nobody matches">
        {() => (
          <>
            <div className="hidden lg:block">
              <div className={TABLE_FRAME}>
                <Table>
                  <caption className="sr-only">Staff attendance, {dayName(date)}</caption>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead><Checkbox className={TICK} aria-label={`Select all ${rows.length}`} checked={chosen.length === rows.length && rows.length > 0} indeterminate={chosen.length > 0 && chosen.length < rows.length}
                        onCheckedChange={(on) => setPicked(new Set(on ? rows.map((r) => r.user_id) : []))} /></TableHead>
                      <TableHead>Employee name</TableHead><TableHead>Clock-in &amp; Out</TableHead><TableHead>Overtime</TableHead><TableHead>Status</TableHead><TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.slice(at * size, at * size + size).map((r) => (
                      <TableRow key={r.user_id} data-state={picked.has(r.user_id) ? 'selected' : undefined}>
                        <TableCell><Checkbox className={TICK} aria-label={`Select ${r.name}`} checked={picked.has(r.user_id)} onCheckedChange={(on) => toggle(r.user_id, on)} /></TableCell>
                        <TableCell>
                          <span className="flex min-w-0 items-center gap-3">
                            <Avatar name={r.name} />
                            <span className="min-w-0 max-w-48">
                              <span className="block truncate font-bold">{r.name}</span>
                              <span className="block truncate text-sm text-muted-foreground">{r.email ?? r.roles}</span>
                            </span>
                          </span>
                        </TableCell>
                        <TableCell><InOut j={r.j} /></TableCell>
                        <TableCell className="whitespace-nowrap">{r.j.overtime ? hm(r.j.overtime) : '–'}</TableCell>
                        <TableCell><RowTag tone={r.j.tone}>{r.j.label}</RowTag></TableCell>
                        <TableCell>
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
            <ListCard className="lg:hidden">
              {rows.map((r) => (
                <CompactRow
                  key={r.user_id}
                  to={`/owner/team/${r.user_id}`}
                  avatar={<Avatar name={r.name} />}
                  title={r.name}
                  phone={r.phone}
                  tag={<RowTag tone={r.j.tone}>{r.j.label}</RowTag>}
                  meta={r.j.in ? (
                    <>
                      <Time iso={r.j.in} flag={r.j.late ? 'late' : undefined} /> to {r.j.label === 'Inside' ? 'now' : <Time iso={r.j.out} flag={r.j.early ? 'left early' : undefined} />}
                      {r.j.worked ? ` · ${hm(r.j.worked)}` : ''}{r.j.overtime ? ` · ${hm(r.j.overtime)} overtime` : ''}
                    </>
                  ) : r.roles}
                />
              ))}
            </ListCard>
          </>
        )}
      </QueryList>
    </>
  )
}
