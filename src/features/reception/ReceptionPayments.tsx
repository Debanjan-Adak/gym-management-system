import { CaretDown, CaretUp, CaretUpDown } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { DateRangeInput } from '@/components/shared/DateInput'
import { Dropdown } from '@/components/shared/Dropdown'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Amount, Avatar, CompactRow, ListCard, Pager, RowTag, StatStrip, usePaged } from '@/components/shared/ListCard'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { SearchField } from '@/components/shared/SearchField'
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
    <th scope="col" aria-sort={sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={`px-3 py-3 font-semibold first:pl-6 last:pr-6 ${right ? 'text-right' : ''}`}>
      <button type="button" onClick={() => flip(k)} className={`inline-flex items-center gap-1 rounded-full px-2 py-1 hover:bg-foreground/10 ${sort.key === k ? 'text-foreground' : ''}`}>
        {children}
        {sort.key === k ? (sort.dir === 'asc' ? <CaretUp size={14} weight="bold" aria-hidden="true" /> : <CaretDown size={14} weight="bold" aria-hidden="true" />) : <CaretUpDown size={14} aria-hidden="true" />}
      </button>
    </th>
  )

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Payments</h1>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterTabs label="Period" value={period} onChange={setPeriod} tabs={[{ id: 'today', label: 'Today' }, { id: 'week', label: '7 days' }, { id: 'month', label: 'This month' }, { id: 'custom', label: 'Custom' }]} />
        {period === 'custom' && (
          <DateRangeInput label="Period" max={today} from={custom.from} to={custom.to} onChange={(r) => setCustom((c) => ({ from: r.from ?? c.from, to: r.to ?? c.to }))}
            className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-5 text-base hover:bg-foreground/5 sm:ml-auto sm:w-72" />
        )}
      </div>
      <StatStrip uniform loading={summary.isPending} items={[
        { label: 'Collected, after refunds', value: summary.data ? formatINR(total) : '–' },
        { label: 'Payments', value: rows.filter((p) => p.status === 'SUCCESS').length },
        { label: 'Pending', value: count('PENDING') },
        { label: 'Refunded', value: formatINR(refunded) },
      ]} />

      <div className="mb-3 grid gap-3">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 overflow-x-auto">
            <FilterTabs label="Payment status" value={status} onChange={setStatus} tabs={[
              { id: 'all', label: 'All', count: count('all') }, { id: 'SUCCESS', label: 'Paid', count: count('SUCCESS') },
              { id: 'PENDING', label: 'Pending', count: count('PENDING') }, { id: 'FAILED', label: 'Failed', count: count('FAILED') },
            ]} />
          </div>
          {shown.length > 0 && <CsvIconAction onClick={csv} />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Method" className="flex flex-wrap gap-1.5">
            {['all', ...methods].map((m) => (
              <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}
                className={`h-10 rounded-full px-4 text-sm font-semibold ${method === m ? 'bg-foreground text-background' : 'border'}`}>
                {m === 'all' ? 'All methods' : METHOD[m] ?? m}
              </button>
            ))}
          </div>
          <div className="lg:hidden">
            <Dropdown label="Sort" value={`${sort.key}-${sort.dir}`} onChange={(v) => { const [key, dir] = v.split('-') as [Key, Dir]; setSort({ key, dir }) }} options={[
              { value: 'date-desc', label: 'Newest first' }, { value: 'date-asc', label: 'Oldest first' },
              { value: 'amount-desc', label: 'Highest amount' }, { value: 'amount-asc', label: 'Lowest amount' },
              { value: 'member-asc', label: 'Member A to Z' }, { value: 'status-asc', label: 'Status' },
            ]} />
          </div>
          <SearchField value={q} onChange={setQ} label="Search payments" placeholder="Member or reference" className="min-w-0 flex-[1_1_14rem] lg:ml-auto lg:max-w-xs" />
        </div>
      </div>

      {query.isPending ? <ListSkeleton rows={5} label="Loading payments" />
        : query.isError ? <p role="alert" className="text-sm">Couldn&apos;t load payments. <button onClick={() => query.refetch()} className="underline">Try again</button></p>
        : shown.length === 0 ? <p className="rounded-[var(--radius-lg)] border bg-card py-10 text-center text-sm text-muted-foreground">{rows.length === 0 ? 'No payments in this period' : 'No payments match. Try another status, method or search.'}</p>
        : (
          <div className="overflow-hidden rounded-[var(--radius-lg)] border bg-card">
            <table className="hidden w-full text-left text-[0.9375rem] lg:table">
              <thead className="bg-secondary text-[0.8125rem] text-muted-foreground">
                <tr><Th k="member">Member</Th><Th k="date">Date</Th><Th k="method">Method</Th><Th k="amount" right>Amount</Th><Th k="status">Status</Th></tr>
              </thead>
              <tbody>
                {paged.rows.map((p) => (
                  <tr key={p.id} className="border-t border-dashed hover:bg-foreground/5">
                    <td className="py-2.5 pl-6 pr-3"><Link to={`/reception/members/${p.member_user_id}`} className="flex items-center gap-3 font-semibold"><Avatar name={p.name} />{p.name}</Link></td>
                    <td className="px-3 py-2.5 text-muted-foreground">{shortDate(when(p))} · {shortAgo(when(p))}</td>
                    <td className="px-3 py-2.5">{METHOD[p.payment_method] ?? p.payment_method}</td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums">{formatINR(Number(p.amount))}</td>
                    <td className="py-2.5 pl-3 pr-6"><RowTag tone={tone(p.status)}>{STATUS[p.status] ?? p.status}</RowTag></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="lg:hidden">
              <ListCard className="border-0 bg-transparent">
                {paged.rows.map((p) => (
                  <CompactRow
                    key={p.id}
                    to={`/reception/members/${p.member_user_id}`}
                    avatar={<Avatar name={p.name} />}
                    title={p.name}
                    tag={<RowTag tone={tone(p.status)}>{STATUS[p.status] ?? p.status}</RowTag>}
                    phone={p.phone}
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
