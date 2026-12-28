import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Row, RowGroup } from '@/components/kit'
import { FilterChips, FilterRow } from '@/components/shared/FilterChips'
import { Avatar } from '@/components/shared/ListCard'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { NoValue } from '@/components/shared/NoValue'
import { SearchField, STICKY_PC } from '@/components/shared/SearchField'
import { RoleTags } from '@/components/shared/StatusTag'
import { Unavailable } from '@/components/shared/Unavailable'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { downloadCsv } from '@/lib/csv'
import { useWide } from '@/lib/useWide'
import { todayIst } from '../ist'
import { CELL, HEAD_ROW, TABLE_CARD } from '../table-parts'
import { useTeamPeriod } from './api'
import type { Person } from './AttendanceDay'
import { hm } from './day'
import { sumPeriod, type PeriodRow } from './team-period'

const FILTERS = [{ value: 'late', label: 'Late' }, { value: 'absent', label: 'Absent' }] as const
const daysOf = (r: PeriodRow) => (r.shifts === null ? `${r.came} ${r.came === 1 ? 'day' : 'days'}` : `${r.came} of ${r.shifts} ${r.shifts === 1 ? 'day' : 'days'}`)

/** The whole team over more than one day: days came, hours, and how often each was late or absent. */
export function TeamPeriod({ people, from, to }: { people: Person[]; from: string; to: string }) {
  const navigate = useNavigate()
  const wide = useWide()
  const today = todayIst()
  const [q, setQ] = useState('')
  const [only, setOnly] = useState<'late' | 'absent' | null>(null)
  const query = useTeamPeriod(people.map((p) => p.user_id), from, to > today ? today : to)
  if (query.isLoadingError) return <Unavailable error={query.error} onRetry={() => void query.refetch()} />
  const all = people.map((p) => ({ ...p, sum: sumPeriod((query.data?.days ?? []).filter((d) => d.user_id === p.user_id), (query.data?.scans ?? []).filter((s) => s.member_user_id === p.user_id), today) }))
  const rows = all.filter((r) => (!only || r.sum[only] > 0) && `${r.name} ${r.roles}`.toLowerCase().includes(q.trim().toLowerCase()))
  const exportCsv = () => downloadCsv(`staff-attendance-${from}-to-${to}.csv`, [
    ['Name', 'Role', 'Days came', 'Shift days', 'Minutes', 'Late', 'Absent'],
    ...rows.map((r) => [r.name, r.roles, r.sum.came, r.sum.shifts ?? '', r.sum.minutes, r.sum.late, r.sum.absent]),
  ])
  return (
    <>
      <div className={`max-lg:contents ${STICKY_PC} lg:mb-2 lg:flex lg:items-center lg:gap-2 lg:[&>.kit-filters]:mb-0`}>
        {wide && <SearchField value={q} onChange={setQ} label="Search staff" className="w-60" />}
        <FilterRow>
          <FilterChips status value={only} onChange={setOnly} options={FILTERS.map((f) => ({ ...f, count: query.data && all.filter((r) => r.sum[f.value] > 0).length }))} />
        </FilterRow>
        {wide && rows.length > 0 && <span className="ml-auto"><CsvIconAction onClick={exportCsv} /></span>}
      </div>
      {wide && !query.isPending && rows.length > 0 ? (
        <div className={TABLE_CARD}>
          <Table className="border-spacing-y-0">
            <caption className="sr-only">Team attendance</caption>
            <TableHeader>
              <TableRow className={HEAD_ROW}><TableHead>Name</TableHead><TableHead>Role</TableHead><TableHead className="text-right">Days</TableHead><TableHead className="text-right">Hours</TableHead><TableHead className="text-right">Late</TableHead><TableHead className="text-right">Absent</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.user_id} onClick={() => void navigate(`/owner/team/${r.user_id}`)} className="cursor-pointer">
                  <TableCell className={CELL}><button type="button" className="flex min-h-11 min-w-0 items-center gap-3 text-left font-bold"><Avatar name={r.name} />{r.name}</button></TableCell>
                  <TableCell className={CELL}><RoleTags roles={r.roles} /></TableCell>
                  <TableCell className={`${CELL} text-right tabular-nums`}>{daysOf(r.sum)}</TableCell>
                  <TableCell className={`${CELL} text-right tabular-nums`}>{r.sum.minutes ? hm(r.sum.minutes) : <NoValue />}</TableCell>
                  <TableCell className={`${CELL} text-right tabular-nums ${r.sum.late ? 'font-bold text-[var(--warning)]' : ''}`}>{r.sum.late || <NoValue />}</TableCell>
                  <TableCell className={`${CELL} text-right tabular-nums ${r.sum.absent ? 'font-bold text-[var(--danger)]' : ''}`}>{r.sum.absent || <NoValue />}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <RowGroup title="Team" count={rows.length} loading={query.isPending} empty="Nobody matches">
          {rows.map((r) => (
            <Row key={r.user_id} to={`/owner/team/${r.user_id}`} avatar={<Avatar name={r.name} />} title={r.name}
              line={`${daysOf(r.sum)}${r.sum.minutes ? `, ${hm(r.sum.minutes)}` : ''}`}
              status={r.sum.absent ? { label: `${r.sum.absent} absent`, tone: 'bad' } : r.sum.late ? { label: `${r.sum.late} late`, tone: 'warn' } : undefined} />
          ))}
        </RowGroup>
      )}
    </>
  )
}
