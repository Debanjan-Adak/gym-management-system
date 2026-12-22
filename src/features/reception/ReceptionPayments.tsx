import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { dialable } from '@/components/shared/ContactIcons'
import { DateRangeInput } from '@/components/shared/DateInput'
import { Dropdown } from '@/components/shared/Dropdown'
import { Block, PageHead, PillBars, Row, RowGroup } from '@/components/kit'
import { Avatar, Pager, RowTag, usePaged } from '@/components/shared/ListCard'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { DataToolbar, SortLabel } from '@/components/shared/DataTable'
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
const PERIODS: { value: Period; label: string }[] = [{ value: 'today', label: 'Today' }, { value: 'week', label: '7 days' }, { value: 'month', label: 'Month' }, { value: 'custom', label: 'Custom' }]
type Key = 'date' | 'member' | 'method' | 'amount' | 'status'
type Dir = 'asc' | 'desc'

const tone = (s: string) => (s === 'SUCCESS' ? 'good' : s === 'PENDING' ? 'warn' : 'bad') as 'good' | 'warn' | 'bad'

/** The front desk's payments: the money for the period (picked on the title line), then every payment in a table you can filter, search and sort. */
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
  // Money taken on each day of the period (the last two weeks of a longer one), from the successful payments.
  const days = (() => {
    const out: string[] = []
    for (let d = to; d >= from && out.length < 14; d = addDays(d, -1)) out.unshift(d)
    return out.map((day) => ({
      label: String(Number(day.slice(8))),
      value: rows.filter((p) => p.status === 'SUCCESS' && new Date(p.paid_at ?? p.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === day).reduce((s, p) => s + Number(p.amount), 0),
    }))
  })()
  const collected = summary.data ? formatINR(total) : '–'
  const refunds = summary.data ? formatINR(refunded) : '–'
  // Both money figures share one number size: equal widths, fitted to the longer one, under one cap.
  const fit = collected.length >= refunds.length ? collected : refunds
  const figures = '[--fig-cap:3rem]'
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
      <PageHead title="Payments" avatar={
        <span className="kit-tone-ink kit-card inline-flex min-h-12 items-center rounded-full px-3">
          <Dropdown label="Period" value={period} options={PERIODS} onChange={setPeriod} align="right" />
        </span>
      } />
      {period === 'custom' && (
        <DateRangeInput label="Period" max={today} from={custom.from} to={custom.to} onChange={(r) => setCustom((c) => ({ from: r.from ?? c.from, to: r.to ?? c.to }))}
          className="mb-4 h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-4 text-base hover:bg-foreground/5 sm:w-72" />
      )}
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-12">
        <Block
          tone="orange" size="hero" label="Net collected" figure={collected} fit={fit} loading={summary.isPending} className={`${figures} lg:col-span-8`}
          visual={rows.some((p) => p.status === 'SUCCESS') && days.length > 1 && <PillBars caption="Money taken by day" format={formatINR} data={days} size="lg" />}
        />
        <div className="col-span-2 grid grid-cols-2 gap-2 lg:col-span-4">
          <Block label="Refunded" figure={refunds} loading={summary.isPending} className={`${figures} col-span-2`} />
          <Block label="Paid" figure={query.data ? String(count('SUCCESS')) : '–'} loading={query.isPending} />
          <Block label="Pending" figure={query.data ? String(count('PENDING')) : '–'} loading={query.isPending} onOpen={() => setStatus('PENDING')} />
        </div>
      </div>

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
        action={<><p className="text-sm text-muted-foreground max-lg:hidden"><span className="font-semibold tabular-nums text-foreground">{shown.length}</span> {shown.length === 1 ? 'payment' : 'payments'}</p>{shown.length > 0 && <CsvIconAction onClick={csv} />}</>}
      />

      {query.isPending ? <ListSkeleton rows={5} label="Loading payments" />
        : query.isError ? <p role="alert" className="text-sm">Couldn’t load payments. <button onClick={() => query.refetch()} className="underline">Try again</button></p>
        : shown.length === 0 ? <p className="rounded-[var(--radius-lg)] border bg-card py-12 text-center text-sm text-muted-foreground">{rows.length === 0 ? 'No payments' : 'No match'}</p>
        : (
          <div className="lg:overflow-hidden lg:rounded-[var(--radius-lg)] lg:bg-[var(--surface)] lg:p-2">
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
            <RowGroup title="Payments" count={shown.length} className="lg:hidden">
              {paged.rows.map((p) => (
                <Row
                  key={p.id}
                  to={`/reception/members/${p.member_user_id}`}
                  avatar={<Avatar name={p.name} />}
                  title={p.name}
                  truncate
                  line={<><span className="block truncate font-bold tabular-nums text-foreground">{formatINR(Number(p.amount))}</span>{shortDate(when(p))} · {METHOD[p.payment_method] ?? p.payment_method}</>}
                  status={{ label: STATUS[p.status] ?? p.status, tone: tone(p.status) }}
                />
              ))}
            </RowGroup>
            <div className="lg:px-6"><Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} /></div>
          </div>
        )}
    </>
  )
}
