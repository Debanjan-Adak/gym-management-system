import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { dialable } from '@/components/shared/ContactIcons'
import { DateRangeInput } from '@/components/shared/DateInput'
import { Dropdown } from '@/components/shared/Dropdown'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Amount, Avatar, CompactRow, ListCard, Pager, RowTag, StatStrip, usePaged } from '@/components/shared/ListCard'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { DataToolbar, SortLabel } from '@/components/shared/DataTable'
import { TABLE_FRAME } from '@/components/shared/StatusTag'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { downloadCsv } from '@/lib/csv'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { addDays, todayIst } from '../owner/ist'
import { useFinancialSummary, usePaymentsBetween } from './reception-api'

const METHOD: Record<string, string> = { UPI: 'UPI', CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other' }
const STATUS: Record<string, string> = { SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' }
type Period = 'today' | 'week' | 'month' | 'custom'
type Key = 'date' | 'member' | 'method' | 'amount' | 'status'
type Dir = 'asc' | 'desc'

const tone = (s: string) => (s === 'SUCCESS' ? 'good' : s === 'PENDING' ? 'warn' : 'bad') as 'good' | 'warn' | 'bad'

/** The front desk's payments: figures for the period, then every payment in a table you can filter, search and sort. */
export function ReceptionPaymentsPage() {
  const navigate = useNavigate()
  const [today] = useState(todayIst)
  const [period, setPeriod] = useState<Period>('week')
  const [custom, setCustom] = useState({ from: addDays(today, -89), to: today })
  const [status, setStatus] = useState<'all' | 'SUCCESS' | 'PENDING' | 'FAILED'>('all')
  const [method, setMethod] = useState('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ key: Key; dir: Dir }>({ key: 'date', dir: 'desc' })

  const from = period === 'today' ? today : period === 'week' ? addDays(today, -6) : period === 'month' ? `${today.slice(0, 7)}-01` : custom.from
  const to = period === 'custom' ? custom.to : today
  const summary = useFinancialSummary(from, to)
  const query = usePaymentsBetween(from, to)
  const rows = query.data ?? []

  const total = (summary.data ?? []).reduce((s, r) => s + Number(r.net), 0)
  const refunded = (summary.data ?? []).reduce((s, r) => s + Number(r.refunded), 0)
  const count = (st: string) => rows.filter((p) => st === 'all' || p.status === st).length
  const methods = [...new Set(rows.map((p) => p.payment_method))]
  const needle = q.trim().toLowerCase()

  const shown = useMemo(() => {
    const list = rows.filter((p) =>
      (status === 'all' || p.status === status) && (method === 'all' || p.payment_method === method) &&
      (!needle || `${p.name} ${p.provider_reference ?? ''}`.toLowerCase().includes(needle)))
    const m = sort.dir === 'asc' ? 1 : -1
    return [...list].sort((a, b) => {
      switch (sort.key) {
        case 'member': return m * a.name.localeCompare(b.name)
        case 'method': return m * a.payment_method.localeCompare(b.payment_method)
        case 'amount': return m * (Number(a.amount) - Number(b.amount))
        case 'status': return m * a.status.localeCompare(b.status)
        default: return m * (a.paid_at ?? a.created_at).localeCompare(b.paid_at ?? b.created_at)
      }
    })
  }, [rows, status, method, needle, sort])
  const paged = usePaged(shown)
  const when = (p: (typeof rows)[number]) => p.paid_at ?? p.created_at
  const flip = (key: Key) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'member' || key === 'method' ? 'asc' : 'desc' }))
  const csv = () => downloadCsv(`payments-${from}-to-${to}.csv`, [
    ['Date', 'Member', 'Amount (INR)', 'Method', 'Status', 'Reference'],
    ...shown.map((p) => [when(p).slice(0, 10), p.name, p.amount, p.payment_method, p.status, p.provider_reference]),
  ])

  const Th = ({ k, children, right }: { k: Key; children: string; right?: boolean }) => (
    <TableHead aria-sort={sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={`h-11 ${right ? 'text-right' : ''}`}>
      <button type="button" onClick={() => flip(k)} className={`inline-flex items-center gap-2 ${right ? 'w-full justify-end' : ''}`}><SortLabel label={children} sorted={sort.key === k ? sort.dir : false} /></button>
    </TableHead>
  )

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Payments</h1>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterTabs label="Period" value={period} onChange={setPeriod} tabs={[{ id: 'today', label: 'Today' }, { id: 'week', label: '7 days' }, { id: 'month', label: 'This month' }, { id: 'custom', label: 'Custom' }]} />
        {period === 'custom' && (
          <DateRangeInput label="Period" max={today} from={custom.from} to={custom.to} onChange={(r) => setCustom((c) => ({ from: r.from ?? c.from, to: r.to ?? c.to }))}
            className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-4 text-base hover:bg-foreground/5 sm:ml-auto sm:w-72" />
        )}
      </div>
      <StatStrip uniform loading={summary.isPending} items={[
        { label: 'Collected, after refunds', value: summary.data ? formatINR(total) : '–' },
        { label: 'Payments', value: rows.filter((p) => p.status === 'SUCCESS').length },
        { label: 'Pending', value: count('PENDING') },
        { label: 'Refunded', value: formatINR(refunded) },
      ]} />

      <DataToolbar
        search={q}
        onSearch={setQ}
        placeholder="Member or reference"
        status={{ value: status, onChange: (v) => setStatus(v as typeof status), options: [
          { value: 'all', label: 'All', count: count('all') }, { value: 'SUCCESS', label: 'Paid', count: count('SUCCESS') },
          { value: 'PENDING', label: 'Pending', count: count('PENDING') }, { value: 'FAILED', label: 'Failed', count: count('FAILED') },
        ] }}
        filters={
          <>
            <Dropdown label="Method" value={method} onChange={setMethod} options={[{ value: 'all', label: 'All methods' }, ...methods.map((m) => ({ value: m, label: METHOD[m] ?? m }))]} />
            <div className="lg:hidden">
              <Dropdown label="Sort" value={`${sort.key}-${sort.dir}`} onChange={(v) => { const [key, dir] = v.split('-') as [Key, Dir]; setSort({ key, dir }) }} options={[
                { value: 'date-desc', label: 'Newest first' }, { value: 'date-asc', label: 'Oldest first' },
                { value: 'amount-desc', label: 'Highest amount' }, { value: 'amount-asc', label: 'Lowest amount' },
                { value: 'member-asc', label: 'Member A to Z' }, { value: 'status-asc', label: 'Status' },
              ]} />
            </div>
          </>
        }
        action={<><p className="text-xs text-muted-foreground"><span className="font-semibold tabular-nums text-foreground">{shown.length}</span> {shown.length === 1 ? 'payment' : 'payments'}</p>{shown.length > 0 && <CsvIconAction onClick={csv} />}</>}
      />

      {query.isPending ? <ListSkeleton rows={5} label="Loading payments" />
        : query.isError ? <p role="alert" className="text-sm">Couldn&apos;t load payments. <button onClick={() => query.refetch()} className="underline">Try again</button></p>
        : shown.length === 0 ? <p className="rounded-[var(--radius-lg)] border bg-card py-12 text-center text-sm text-muted-foreground">{rows.length === 0 ? 'No payments in this period' : 'No payments match. Try another status, method or search.'}</p>
        : (
          <div className={TABLE_FRAME}>
            <Table className="hidden lg:table">
              <TableHeader>
                <TableRow className="hover:bg-transparent"><Th k="member">Member</Th><Th k="date">Date</Th><Th k="method">Method</Th><Th k="amount" right>Amount</Th><Th k="status">Status</Th><TableHead className="w-16"><span className="sr-only">Actions</span></TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {paged.rows.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell><Link to={`/reception/members/${p.member_user_id}`} className="flex items-center gap-3 font-semibold"><Avatar name={p.name} />{p.name}</Link></TableCell>
                    <TableCell className="text-muted-foreground">{shortDate(when(p))} · {shortAgo(when(p))}</TableCell>
                    <TableCell>{METHOD[p.payment_method] ?? p.payment_method}</TableCell>
                    <TableCell className="text-right font-bold tabular-nums">{formatINR(Number(p.amount))}</TableCell>
                    <TableCell><RowTag tone={tone(p.status)}>{STATUS[p.status] ?? p.status}</RowTag></TableCell>
                    <TableCell className="w-16 text-right">
                      <RowMenu label={`Actions for ${p.name}'s payment`}>
                        {(close) => (
                          <>
                            <MenuItem onClick={() => { close(); navigate(`/reception/members/${p.member_user_id}`) }}>Open member</MenuItem>
                            <MenuItem disabled={!dialable(p.phone)} onClick={() => { close(); window.location.href = `tel:${dialable(p.phone)}` }}>Call</MenuItem>
                          </>
                        )}
                      </RowMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="lg:hidden">
              <ListCard className="border-0 bg-transparent">
                {paged.rows.map((p) => (
                  <CompactRow
                    key={p.id}
                    to={`/reception/members/${p.member_user_id}`}
                    avatar={<Avatar name={p.name} />}
                    title={p.name}
                    tag={<RowTag tone={tone(p.status)}>{STATUS[p.status] ?? p.status}</RowTag>}
                    action={
                      <RowMenu label={`Actions for ${p.name}`}>
                        {(close) => (
                          <>
                            <MenuItem onClick={() => { close(); navigate(`/reception/members/${p.member_user_id}`) }}>Open member</MenuItem>
                            <MenuItem disabled={!dialable(p.phone)} onClick={() => { close(); window.location.href = `tel:${dialable(p.phone)}` }}>Call</MenuItem>
                            <MenuItem disabled={!dialable(p.phone)} onClick={() => { close(); window.open(`https://wa.me/${dialable(p.phone)!.replace('+', '')}`, '_blank', 'noopener,noreferrer') }}>WhatsApp</MenuItem>
                          </>
                        )}
                      </RowMenu>
                    }
                    meta={`${shortDate(when(p))} · ${METHOD[p.payment_method] ?? p.payment_method}`}
                    value={<Amount value={formatINR(Number(p.amount))} />}
                  />
                ))}
              </ListCard>
            </div>
            <div className="px-4 lg:px-6"><Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} /></div>
          </div>
        )}
    </>
  )
}
