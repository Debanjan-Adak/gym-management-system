import { DownloadSimple } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { dialable } from '@/components/shared/ContactIcons'
import { DataPagination } from '@/components/shared/DataTable'
import { Avatar } from '@/components/shared/ListCard'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { btn, tagCls, type Tone } from '@/components/shared/styles'
import { TempPassword } from '../staff/TempPassword'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Row, RowGroup } from '@/components/kit'
import { downloadCsv } from '@/lib/csv'
import { formatINR } from '@/lib/format'
import { CELL, HEAD_ROW, TABLE_CARD, Tick } from './table-parts'

export type TeamRow = {
  user_id: string
  name: string
  email: string | null
  phone: string | null
  photo: string | null
  roles: string
  salary: number | null
  net: number | null
  cut: number
  /** "3 late · 1 absent", or null. */
  issues: string | null
  brought: number | null
  status: { label: string; tone: Tone }
  to: string
}

const money = (n: number | null) => (n == null ? '\u2013' : formatINR(n))

/** Everyone on the team: a table with tick boxes on PC, rows on phones. */
export function TeamList({ title, rows, wide, month }: { title: string; rows: TeamRow[]; wide: boolean; month: string }) {
  const navigate = useNavigate()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(10)
  const [resetting, setResetting] = useState<TeamRow | null>(null)
  const [asking, setAsking] = useState(false)
  const passwordItem = (r: TeamRow, close: () => void) => <MenuItem onClick={() => { close(); setResetting(r); setAsking(true) }}>Set a temporary password</MenuItem>
  const password = resetting && <TempPassword key={resetting.user_id} userId={resetting.user_id} name={resetting.name} asking={asking} onAsking={setAsking} />
  if (!wide) {
    return (
      <>
      <RowGroup title={title} count={rows.length} empty="Nobody matches">
        {rows.map((r) => (
          <Row key={r.user_id} to={r.to} avatar={<Avatar name={r.name} path={r.photo} />} title={r.name}
            line={<span className="flex min-w-0 flex-wrap items-center gap-x-2">
              <span className={tagCls(r.status.tone)}>{r.status.label}</span>
              {r.net != null && <span className="money whitespace-nowrap tabular-nums">{formatINR(r.net)}</span>}
            </span>}
            menu={<RowMenu label={`Actions for ${r.name}`}>{(close) => passwordItem(r, close)}</RowMenu>} />
        ))}
      </RowGroup>
      {password}
      </>
    )
  }
  const at = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1))
  const pageRows = rows.slice(at * size, at * size + size)
  const chosen = rows.filter((r) => picked.has(r.user_id))
  const pick = (ids: string[], on: boolean) => setPicked((s) => { const n = new Set(s); for (const id of ids) if (on) n.add(id); else n.delete(id); return n })
  const download = () => downloadCsv(`staff-pay-${month.slice(0, 7)}.csv`, [
    ['Name', 'Email', 'Phone', 'Role', 'Salary', 'Cut', 'To pay', 'Status'],
    ...chosen.map((r) => [r.name, r.email, r.phone, r.roles, r.salary, r.cut, r.net, r.status.label]),
  ])
  return (
    <div>
      {chosen.length > 0 && (
        <div className="mb-4 flex items-center gap-3">
          <p className="mr-auto text-base font-bold tabular-nums" aria-live="polite">{chosen.length} selected</p>
          <button type="button" onClick={download} className={btn('secondary', 'md')}><DownloadSimple weight="bold" aria-hidden="true" />Download CSV</button>
          <button type="button" onClick={() => setPicked(new Set())} className={btn('quiet', 'md')}>Clear</button>
        </div>
      )}
      <div className={TABLE_CARD}>
        <Table className="border-spacing-y-0">
          <caption className="sr-only">{title} and pay</caption>
          <TableHeader>
            <TableRow className={HEAD_ROW}>
              <TableHead className="w-11 px-2"><Tick label="Select everyone on this page" checked={pageRows.length > 0 && pageRows.every((r) => picked.has(r.user_id))} onChange={(v) => pick(pageRows.map((r) => r.user_id), v)} /></TableHead>
              <TableHead>Employee name</TableHead><TableHead className="max-xl:hidden">Role</TableHead><TableHead className="max-xl:hidden">This month</TableHead>
              <TableHead className="text-right max-xl:hidden">Salary</TableHead><TableHead className="text-right">To pay</TableHead>
              <TableHead>Status</TableHead><TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageRows.map((r) => {
              const num = dialable(r.phone)
              return (
                <TableRow key={r.user_id} data-state={picked.has(r.user_id) ? 'selected' : undefined}>
                  <TableCell className={`${CELL} w-11 px-2`}><Tick label={`Select ${r.name}`} checked={picked.has(r.user_id)} onChange={(v) => pick([r.user_id], v)} /></TableCell>
                  <TableCell className={CELL}>
                    <Link to={r.to} className="flex min-w-0 items-center gap-3">
                      <Avatar name={r.name} path={r.photo} />
                      <span className="min-w-0 max-w-40 xl:max-w-56">
                        <span className="block truncate font-bold">{r.name}</span>
                        {/* The Role column needs a wide screen: below it the role sits under the name. */}
                        <span className="block truncate text-sm text-muted-foreground xl:hidden">{r.roles}</span>
                        <span className="block truncate text-sm text-muted-foreground max-xl:hidden">{r.email ?? r.roles}</span>
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className={`${CELL} max-xl:hidden`}>{r.roles}</TableCell>
                  <TableCell className={`${CELL} max-xl:hidden`}>
                    <span className="block">{r.issues ?? (r.salary == null ? '\u2013' : 'No late days')}</span>
                    {(r.cut > 0 || r.brought != null) && <span className="block text-sm text-muted-foreground">{r.cut > 0 && <><span className="text-[var(--danger)] tabular-nums">{formatINR(r.cut)}</span> cut</>}{r.cut > 0 && r.brought != null && ' \u00b7 '}{r.brought != null && <>brought in <span className="money">{formatINR(r.brought)}</span></>}</span>}
                  </TableCell>
                  <TableCell className={`${CELL} whitespace-nowrap text-right money max-xl:hidden`}>{money(r.salary)}</TableCell>
                  <TableCell className={`${CELL} whitespace-nowrap text-right font-bold money`}>{money(r.net)}</TableCell>
                  <TableCell className={CELL}><span className={tagCls(r.status.tone)}>{r.status.label}</span></TableCell>
                  <TableCell className={CELL}>
                    <RowMenu label={`Actions for ${r.name}`}>
                      {(close) => (
                        <>
                          <MenuItem onClick={() => { close(); void navigate(r.to) }}>Open profile</MenuItem>
                          <MenuItem disabled={!num} onClick={() => { close(); window.location.href = `tel:${num}` }}>Call</MenuItem>
                          <MenuItem disabled={!num} onClick={() => { close(); window.open(`https://wa.me/${num?.replace('+', '')}`, '_blank', 'noopener') }}>WhatsApp</MenuItem>
                          {passwordItem(r, close)}
                        </>
                      )}
                    </RowMenu>
                  </TableCell>
                </TableRow>
              )
            })}
            {rows.length === 0 && <TableRow><TableCell colSpan={8} className="h-24 bg-transparent text-center text-muted-foreground">Nobody matches</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      {password}
      <DataPagination page={at} pageSize={size} total={rows.length} onPage={setPage} onPageSize={(n) => { setSize(n); setPage(0) }} />
    </div>
  )
}
