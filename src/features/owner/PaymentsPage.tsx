import { waShare } from '@/lib/contact'
import { useGymName } from '../staff/comms/useGymName'
import { hello, paidText } from '../staff/comms/wa-text'
import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { ChartLineUp, Money, Receipt, Target, WhatsappLogo } from '@phosphor-icons/react'
import { Block, PageHead, Row, RowGroup } from '@/components/kit'
import { shortMoney } from '@/components/kit/geometry'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { dialable } from '@/components/shared/ContactIcons'
import { Sheet } from '@/components/shared/Sheet'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { Avatar, Pager, RowTag, usePaged } from '@/components/shared/ListCard'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { DataToolbar } from '@/components/shared/DataTable'
import { FilterPick } from '@/components/shared/FilterChips'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { downloadCsv } from '@/lib/csv'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { useDirectory } from './api'
import { useFinanceMonthly, useFinanceSummary, usePaymentsInRange, type Range } from './finance-api'
import { usePeriod } from './finance/period'
import { PeriodDates, PeriodMenu } from './finance/PeriodPicker'
import { ProfitChart, TargetForm } from './finance/ProfitChart'
import { istParts, todayIst } from './ist'
import { useWide } from '@/lib/useWide'
import { btn } from '@/components/shared/styles'

const STATUS: Record<string, string> = { SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' }

/** Profit, what came in, what went out and how far the month's goal is: four tiles of one size. */
function Accounts({ range, search }: { range: Range; search: string }) {
  const { data, isLoadingError: isError, isPending, refetch } = useFinanceSummary(range)
  const monthly = useFinanceMonthly(12)
  const [editing, setEditing] = useState(false)
  const thisMonth = `${todayIst().slice(0, 7)}-01`
  const cur = monthly.data?.find((m) => m.month === thisMonth)
  const target = cur?.target ?? null
  const v = (n: number | undefined) => (data === undefined || n === undefined ? '–' : formatINR(n))
  const revenue = v(data?.collected)
  const expenses = v(data ? data.equipment + data.other : undefined)
  const net = v(data?.net)
  // One size for the money tiles: the longest of their figures sets it.
  const goal = shortMoney(formatINR(target ?? 0))
  const fit = [revenue, expenses, net].reduce((a, b) => (b.length > a.length ? b : a))
  return (
    <div className="min-w-0">
      {isError && <p role="alert" className="mb-2 text-base">Couldn’t load totals. <button onClick={() => refetch()} className="min-h-11 underline">Try again</button></p>}
      {monthly.isLoadingError && <p role="alert" className="mb-2 text-base">Couldn’t load the goal. <button onClick={() => monthly.refetch()} className="min-h-11 underline">Try again</button></p>}
      <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
        <Block tone={data && data.net < 0 ? undefined : 'lilac'} owed={!!data && data.net < 0} icon={ChartLineUp} label={data && data.net < 0 ? 'Loss' : 'Profit'} figure={net} fit={fit} loading={isPending} note="After expenses" />
        <Block tone="yellow" icon={Target} label="Goal" loading={monthly.isPending} figure={target ? `${Math.round(((cur?.collected ?? 0) / target) * 100)}%` : '–'}
          note={target ? `of ${goal.figure}${goal.unit ?? ''}` : 'Set a goal'} onOpen={monthly.data ? () => setEditing(true) : undefined} />
        <Block tone="money" icon={Money} label="Revenue" figure={revenue} fit={fit} loading={isPending} note={data ? `${data.payments} ${data.payments === 1 ? 'payment' : 'payments'}` : undefined} />
        <Block tone="pink" icon={Receipt} label="Expenses" figure={expenses} fit={fit} loading={isPending} note="See all" to={`/owner/expenses${search}`} />
      </div>
      <Sheet open={editing} onClose={() => setEditing(false)} title="Monthly goal">
        <TargetForm key={String(target ?? '')} month={thisMonth} current={target} onSaved={() => setEditing(false)} />
      </Sheet>
    </div>
  )
}

const METHOD: Record<string, string> = { UPI: 'UPI', CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other' }
type PayRow = NonNullable<ReturnType<typeof usePaymentsInRange>['data']>[number]

function StatusDot({ s }: { s: string }) {
  return <RowTag tone={s === 'SUCCESS' ? 'good' : s === 'PENDING' ? 'warn' : 'bad'}>{STATUS[s] ?? s}</RowTag>
}

/** The payments in the chosen period, like the Corbel orders queue: a status switch with counts, method chips and a
 *  search, then a table on PC (rows on phones). Tapping a payment opens its details. */
function Payments({ range, label }: { range: Range; label: string }) {
  const navigate = useNavigate()
  const query = usePaymentsInRange(range)
  const directory = useDirectory()
  const name = (id: string) => { const p = directory.data?.get(id); return p?.full_name ?? p?.email ?? 'Member' }
  const [status, setStatus] = useState<'all' | 'SUCCESS' | 'PENDING' | 'FAILED'>('all')
  const [method, setMethod] = useState('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<PayRow | null>(null)
  const gym = useGymName()
  const text = open && (open.status === 'SUCCESS' ? paidText : (n: string | null | undefined) => hello(n, gym))(directory.data?.get(open.member_user_id)?.full_name, open.amount, shortDate(open.paid_at ?? open.created_at), gym)
  const phone = open ? dialable(directory.data?.get(open.member_user_id)?.phone) : null
  const rows = query.data ?? []
  const count = (st: string) => rows.filter((p) => st === 'all' || p.status === st).length
  const methods = [...new Set(rows.map((p) => p.payment_method))]
  const needle = q.trim().toLowerCase()
  const shown = rows.filter((p) =>
    (status === 'all' || p.status === status) && (method === 'all' || p.payment_method === method) &&
    (!needle || `${name(p.member_user_id)} ${p.provider_reference ?? ''}`.toLowerCase().includes(needle)))
  const paged = usePaged(shown)
  const wide = useWide()
  const csv = () => downloadCsv(`payments-${range.from}-to-${range.to}.csv`, [
    ['Date', 'Member', 'Amount (INR)', 'Method', 'Status', 'Reference'],
    ...shown.map((p) => [istParts(p.paid_at ?? p.created_at).date, name(p.member_user_id), p.amount, p.payment_method, p.status, p.provider_reference]),
  ])

  if (query.isPending) return <ListSkeleton rows={5} label="Loading payments" />
  if (query.isLoadingError) return <p role="alert" className="text-base">Couldn’t load payments. <button onClick={() => query.refetch()} className="min-h-11 underline">Try again</button></p>

  const none = rows.length === 0 ? `No payments for ${label}` : 'No matching payments'
  const pager = <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />

  return (
    <>
      <DataToolbar
        search={q}
        onSearch={setQ}
        placeholder="Member or reference"
        status={{ value: status, onChange: (v) => setStatus(v as typeof status), options: [
          { value: 'all', label: 'All', count: count('all') },
          { value: 'SUCCESS', label: 'Paid', count: count('SUCCESS') },
          { value: 'PENDING', label: 'Pending', count: count('PENDING') },
          { value: 'FAILED', label: 'Failed', count: count('FAILED') },
        ] }}
        filters={<FilterPick label="Method" usual="all" value={method} onChange={setMethod} options={[{ value: 'all', label: 'All methods' }, ...methods.map((m) => ({ value: m, label: METHOD[m] ?? m }))]} />}
        action={wide && shown.length > 0 ? <CsvIconAction onClick={csv} /> : undefined}
      />

      {/* PC: a table. */}
      <div className="kit-tone-ink kit-card hidden rounded-[var(--radius-lg)] p-4 lg:block">
        <h2 className="flex min-h-12 items-center text-lg font-extrabold">Transactions<span className="kit-note ml-2 tabular-nums">{shown.length}</span></h2>
        {shown.length === 0 ? <p className="kit-note py-4 text-base">{none}</p> : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Member</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Method</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-16"><span className="sr-only">Actions</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.rows.map((p) => (
                <TableRow key={p.id} tabIndex={0} onClick={() => setOpen(p)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(p) } }} className="cursor-pointer">
                  <TableCell><span className="flex items-center gap-3"><Avatar name={name(p.member_user_id)} /><b className="whitespace-nowrap font-semibold">{name(p.member_user_id)}</b></span></TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{shortDate(p.paid_at ?? p.created_at)} · {shortAgo(p.paid_at ?? p.created_at)}</TableCell>
                  <TableCell>{METHOD[p.payment_method] ?? p.payment_method}</TableCell>
                  <TableCell className={`text-right font-semibold tabular-nums ${p.status === 'SUCCESS' ? 'money' : ''}`}>{formatINR(p.amount)}</TableCell>
                  <TableCell><StatusDot s={p.status} /></TableCell>
                  <TableCell className="w-16 text-right" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <RowMenu label={`Actions for ${name(p.member_user_id)}'s payment`}>
                      {(close) => (
                        <>
                          <MenuItem onClick={() => { close(); setOpen(p) }}>Payment details</MenuItem>
                          <MenuItem onClick={() => { close(); navigate(`/owner/members/${p.member_user_id}?tab=money`) }}>Open member's payments</MenuItem>
                        </>
                      )}
                    </RowMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {pager}
      </div>

      {/* Phones: rows. Tapping one opens its details, with call and WhatsApp there. */}
      <div className="lg:hidden">
        <RowGroup title="Transactions" count={shown.length} empty={none}>
          {paged.rows.map((p) => (
            <Row key={p.id} onClick={() => setOpen(p)} avatar={<Avatar name={name(p.member_user_id)} />} title={name(p.member_user_id)}
              line={<><span className={p.status === 'SUCCESS' ? 'money' : undefined}>{formatINR(p.amount)}</span> · {shortDate(p.paid_at ?? p.created_at)}</>}
              status={{ label: STATUS[p.status] ?? p.status, tone: p.status === 'SUCCESS' ? 'good' : p.status === 'PENDING' ? 'warn' : 'bad' }} />
          ))}
        </RowGroup>
        {pager}
      </div>

      <Sheet open={!!open} onClose={() => setOpen(null)} title="Payment">
        {open && (
          <dl className="grid gap-4">
            <div><dt className="sr-only">Amount</dt><dd className={`text-4xl font-black tabular-nums ${open.status === 'SUCCESS' ? 'money' : ''}`}>{formatINR(open.amount)}</dd></div>
            <div className="flex items-center gap-3"><Avatar name={name(open.member_user_id)} /><div><dt className="sr-only">Member</dt><dd className="font-bold">{name(open.member_user_id)}</dd><dd className="text-base text-muted-foreground">{shortDate(open.paid_at ?? open.created_at)} · {shortAgo(open.paid_at ?? open.created_at)}</dd></div></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-md)] bg-secondary p-3"><dt className="text-base text-muted-foreground">Method</dt><dd className="mt-1 font-semibold">{METHOD[open.payment_method] ?? open.payment_method}</dd></div>
              <div className="rounded-[var(--radius-md)] bg-secondary p-3"><dt className="text-base text-muted-foreground">Status</dt><dd className="mt-1"><StatusDot s={open.status} /></dd></div>
            </div>
            <div className="rounded-[var(--radius-md)] bg-secondary p-3"><dt className="text-base text-muted-foreground">Reference</dt><dd className="mt-1 break-all font-semibold">{open.provider_reference ?? 'None given'}</dd></div>
            <Link to={`/owner/members/${open.member_user_id}?tab=money`} className={btn('primary', 'lg')}>Open member's payments</Link>
            {phone && (
              <div className="grid grid-cols-2 gap-2">
                <a href={`tel:${phone}`} className={btn('secondary', 'lg')}>Call</a>
                <a href={waShare(text ?? '', phone)} target="_blank" rel="noopener noreferrer" className={btn('secondary', 'lg')}><WhatsappLogo weight="fill" aria-hidden="true" />WhatsApp</a>
              </div>
            )}
          </dl>
        )}
      </Sheet>
    </>
  )
}

export default function PaymentsPage() {
  const period = usePeriod()
  const { search } = useLocation()
  // Expenses and members used to be tabs here; old links still find them.
  const old = period.params.get('tab')
  if (old === 'expenses') return <Navigate to="/owner/expenses" replace />
  if (old === 'members') return <Navigate to="/owner/reports?report=movement" replace />
  return (
    <>
      <PageHead title="Payments" avatar={<PeriodMenu period={period} />} />
      <PeriodDates period={period} />
      {/* The four numbers, with the months beside them on a PC. A phone goes straight on to the payments. */}
      <div className="mb-6 grid gap-[var(--tile-gap)] lg:grid-cols-2">
        <Accounts range={period.range} search={search} />
        <div className="grid min-w-0 max-lg:hidden"><ProfitChart tile /></div>
      </div>
      <Payments range={period.range} label={period.label} />
    </>
  )
}
