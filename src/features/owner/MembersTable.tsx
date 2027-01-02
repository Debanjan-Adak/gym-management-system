import { NoValue } from '@/components/shared/NoValue'
import { DownloadSimple } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Avatar } from '@/components/shared/ListCard'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { dialable } from '@/components/shared/ContactIcons'
import { DataPagination, SortLabel } from '@/components/shared/DataTable'
import { MemberStatusTag } from '@/components/shared/StatusTag'
import { daysLeftText } from './ist'
import { btn, tagCls } from '@/components/shared/styles'
import { downloadCsv } from '@/lib/csv'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { shortDate } from '@/lib/short'
import { localPhone } from '@/lib/contact'
import { SelectionBar, type useSelection } from '../staff/AddToGroup'
import { classLabel, idLabel, type DirectoryRow } from '../staff/members-api'
import { formatMinutes } from './ist'
import { CELL, HEAD_ROW, TABLE_CARD, Tick } from './table-parts'

type Key = 'name' | 'plan' | 'ends' | 'seen' | 'visits' | 'time' | 'status'
type Stat = { visits: number; total_minutes: number; last_visit: string | null }

/** Members as a table on wide screens: a column per fact, a sort button on every header, tags for status. Narrower screens keep the rows. */
export function MembersTable({ onOpen, selection, rows, stats, inside, fingerIds, daysLeft, remind, ago, hidden, empty = 'No members here', csv = true }: {
  /** Show a member over the table. Plain clicks on the name link are taken by the page (useMemberPanel). */
  onOpen: (id: string) => void
  selection: ReturnType<typeof useSelection>
  hidden?: Set<string>
  empty?: string
  /** The list can be downloaded: the owner only. */
  csv?: boolean
  rows: DirectoryRow[]
  stats: Map<string, Stat>
  inside: Set<string>
  fingerIds: Map<string, number[]> | undefined
  daysLeft: (m: DirectoryRow) => number | null
  remind: (m: DirectoryRow, left: number) => string | null
  ago: (iso: string) => string
}) {
  const [sort, setSort] = useState<{ key: Key; dir: 'asc' | 'desc' } | null>(null)
  const status = (m: DirectoryRow) => (inside.has(m.user_id) ? 'In gym' : classLabel(m))
  const sorted = useMemo(() => {
    if (!sort) return rows
    const m = sort.dir === 'asc' ? 1 : -1
    const name = (r: DirectoryRow) => r.full_name ?? r.email ?? ''
    const num = (f: (r: DirectoryRow) => number) => (a: DirectoryRow, b: DirectoryRow) => m * (f(a) - f(b))
    const by: Record<Key, (a: DirectoryRow, b: DirectoryRow) => number> = {
      name: (a, b) => m * name(a).localeCompare(name(b)),
      plan: (a, b) => m * (a.sub_plan ?? '').localeCompare(b.sub_plan ?? ''),
      ends: (a, b) => m * (a.sub_end ?? '').localeCompare(b.sub_end ?? ''),
      seen: (a, b) => m * (stats.get(a.user_id)?.last_visit ?? '').localeCompare(stats.get(b.user_id)?.last_visit ?? ''),
      visits: num((r) => stats.get(r.user_id)?.visits ?? 0),
      time: num((r) => stats.get(r.user_id)?.total_minutes ?? 0),
      status: (a, b) => m * status(a).localeCompare(status(b)),
    }
    return [...rows].sort(by[sort.key])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort, stats, inside])
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const pageRows = sorted.slice(page * pageSize, page * pageSize + pageSize)
  const { picked, pick } = selection
  // Only rows still listed count as picked: a filter must not leave people ticked out of sight.
  const chosen = sorted.filter((m) => picked.has(m.user_id))
  const download = () => downloadCsv('members.csv', [
    ['Name', 'Phone', 'Email', 'Plan', 'Ends', 'Status'],
    ...chosen.map((m) => [m.full_name, m.phone, m.email, m.sub_plan, m.sub_end?.slice(0, 10), status(m)]),
  ])
  const flip = (key: Key) => setSort((s) => (s?.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' || key === 'plan' || key === 'status' ? 'asc' : 'desc' }))
  const show = (id: Key | 'phone') => !hidden?.has(id)
  const Th = ({ k, children, right, wide }: { k: Key; children: string; right?: boolean; /** Only from 1280px: the table fits a small PC. */ wide?: boolean }) =>
    !show(k) ? null : (
      <TableHead aria-sort={sort?.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={`h-11 ${right ? 'text-right' : ''} ${wide ? 'max-xl:hidden' : ''}`}>
        <button type="button" onClick={() => flip(k)} className={`inline-flex h-11 w-full min-w-11 items-center gap-2 ${right ? 'justify-end' : ''}`}><SortLabel label={children} sorted={sort?.key === k ? sort.dir : false} /></button>
      </TableHead>
    )
  return (
    <div>
      <SelectionBar over={csv ? 'title' : 'toolbar'} members={chosen} onClear={selection.clear}>
        {csv && <button type="button" onClick={download} className={btn('secondary', 'md')}><DownloadSimple weight="bold" aria-hidden="true" />Download CSV</button>}
      </SelectionBar>
      <div className={TABLE_CARD}>
        <Table className="border-spacing-y-0">
          <caption className="sr-only">Members</caption>
          <TableHeader>
            <TableRow className={HEAD_ROW}>
              <TableHead className="h-11 w-11 px-2"><Tick label="Select everyone on this page" checked={pageRows.length > 0 && pageRows.every((m) => picked.has(m.user_id))} onChange={(v) => pick(pageRows.map((m) => m.user_id), v)} /></TableHead>
              <Th k="name">Member</Th>{show('phone') && <TableHead className="h-11 max-xl:hidden">Phone</TableHead>}
              <Th k="plan">Plan</Th><Th k="ends">Ends</Th><Th k="seen" wide>Last visit</Th>
              <Th k="visits" right wide>Visits</Th><Th k="time" right wide>Time</Th><Th k="status">Status</Th>
              <TableHead className="h-11 w-16"><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageRows.map((m) => {
              const st = stats.get(m.user_id)
              const name = m.full_name ?? m.email ?? 'Member'
              const cls = classLabel(m)
              const left = daysLeft(m)
              const wa = left !== null && left <= 7 ? remind(m, left) : null
              const id = idLabel(fingerIds?.get(m.user_id))
              const num = dialable(m.phone)
              return (
                <TableRow key={m.user_id} data-state={picked.has(m.user_id) ? 'selected' : undefined}>
                  <TableCell className={`${CELL} w-11 px-2`}><Tick label={`Select ${name}`} checked={picked.has(m.user_id)} onChange={(v) => pick([m.user_id], v)} /></TableCell>
                  {show('name') && (
                    <TableCell className={CELL}>
                      <Link to={m.user_id} className="flex items-center gap-3">
                        <Avatar name={name} path={m.avatar_path} />
                        <span className="min-w-0"><span className="block truncate font-bold">{name}</span><span className="block truncate text-base text-muted-foreground">{id ?? m.email}</span></span>
                      </Link>
                    </TableCell>
                  )}
                  {show('phone') && <TableCell className={`${CELL} tabular-nums max-xl:hidden`}>{m.phone ? <a href={`tel:${m.phone}`} className="inline-flex h-11 items-center hover:underline">{localPhone(m.phone)}</a> : <span className="text-muted-foreground">Not saved</span>}</TableCell>}
                  {show('plan') && <TableCell className={CELL}>{m.sub_plan ?? <span className="text-muted-foreground">No plan</span>}</TableCell>}
                  {show('ends') && <TableCell className={`${CELL} whitespace-nowrap tabular-nums`}>{m.sub_end ? shortDate(m.sub_end) : <NoValue />}</TableCell>}
                  {show('seen') && <TableCell className={`${CELL} whitespace-nowrap text-muted-foreground max-xl:hidden`}>{st?.last_visit ? ago(st.last_visit) : 'Not yet'}</TableCell>}
                  {show('visits') && <TableCell className={`${CELL} text-right font-semibold tabular-nums max-xl:hidden`}>{st?.visits ?? 0}</TableCell>}
                  {show('time') && <TableCell className={`${CELL} text-right tabular-nums max-xl:hidden`}>{formatMinutes(st?.total_minutes ?? 0)}</TableCell>}
                  {show('status') && (
                    <TableCell className={CELL}>
                      {cls === 'Active' && !inside.has(m.user_id) && left != null && left >= 0 && left <= 15
                        ? <span className={tagCls('warn')}>{daysLeftText(left)}</span>
                        : <MemberStatusTag label={cls} left={left} inside={inside.has(m.user_id)} />}
                    </TableCell>
                  )}
                  <TableCell className={`${CELL} w-16 text-right`}>
                    <RowMenu label={`Actions for ${name}`}>
                      {(close) => (
                        <>
                          <MenuItem onClick={() => { close(); onOpen(m.user_id) }}>Open profile</MenuItem>
                          <MenuItem disabled={!num} onClick={() => { close(); window.location.href = `tel:${num}` }}>Call</MenuItem>
                          <MenuItem disabled={!num} onClick={() => { close(); window.open(`https://wa.me/${num?.replace('+', '')}`, '_blank', 'noopener') }}>WhatsApp</MenuItem>
                          {wa && <MenuItem onClick={() => { close(); window.open(wa, '_blank', 'noopener') }}>Send renewal reminder</MenuItem>}
                        </>
                      )}
                    </RowMenu>
                  </TableCell>
                </TableRow>
              )
            })}
            {sorted.length === 0 && <TableRow><TableCell colSpan={10} className="h-24 bg-transparent text-center text-muted-foreground">{empty}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      <DataPagination page={Math.min(page, Math.max(0, Math.ceil(sorted.length / pageSize) - 1))} pageSize={pageSize} total={sorted.length} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(0) }} />
    </div>
  )
}
