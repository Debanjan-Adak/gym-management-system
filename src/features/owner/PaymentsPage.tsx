import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { dialable } from '@/components/shared/ContactIcons'
import { Sheet } from '@/components/shared/Sheet'
import { ListSkeleton, TableSkeleton } from '@/components/shared/Skeleton'
import { Amount, Pager, usePaged } from '@/components/shared/ListCard'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { DataToolbar } from '@/components/shared/DataTable'
import { Dropdown } from '@/components/shared/Dropdown'
import { TABLE_FRAME } from '@/components/shared/StatusTag'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { TONE } from '@/components/shared/StatTile'
import { Kpi } from '@/components/shared/KpiTile'
import { downloadCsv } from '@/lib/csv'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { useDirectory, useMovement, useRevenueSeries } from './api'
import { useFinanceMonthly, useFinanceSummary, usePaymentsInRange, type Range } from './finance-api'
import { ExpensesList } from './finance/ExpensesList'
import { PeriodPicker } from './finance/PeriodPicker'
import { usePeriod } from './finance/period'
import { TargetForm } from './finance/ProfitChart'
import { PayDots, ProfitLine, TickGauge } from './finance/BentoCharts'
import { MethodDonut } from './finance/MethodDonut'
import { todayIst } from './ist'
import { btn } from '@/components/shared/styles'

const STATUS: Record<string, string> = { SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' }

type Tab = 'payments' | 'expenses' | 'members'
const TABS: Tab[] = ['payments', 'expenses', 'members']
type Grain = 'week' | 'month'

const bucketLabel = (iso: string, grain: Grain) =>
  grain === 'month'
    ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
    : `Week of ${new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`

const dateStamp = () => new Date().toISOString().slice(0, 10)

/** Money in and out for the chosen range, as four tiles with a small chart each (the last 6 months, this one solid).
 *  Revenue and Expenses open their lists below. */
function Accounts({ range, tab, open }: { range: Range; tab: Tab; open: (t: Tab) => void }) {
  const { data, isError, isPending } = useFinanceSummary(range)
  const v = (n: number | undefined) => (data === undefined || n === undefined ? '–' : formatINR(n))
  const revenue = v(data?.collected)
  const expenses = v(data ? data.equipment + data.other : undefined)
  const net = v(data?.net)
  return (
    <>
      {isError && <p role="alert" className="mb-2 text-sm text-muted-foreground">Couldn't load the totals.</p>}
      <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <Kpi tone={TONE.refOrange} label="Revenue" value={revenue} loading={isPending} open={tab === 'payments'} onOpen={() => open('payments')}>
          {data && <p className="text-sm font-semibold">{data.payments} {data.payments === 1 ? 'payment' : 'payments'}</p>}
        </Kpi>
        <Kpi tone={TONE.refLilac} label="Expenses" value={expenses} loading={isPending} open={tab === 'expenses'} onOpen={() => open('expenses')}>
          {data && <p className="text-sm font-semibold">{data.equipment + data.other === 0 ? 'None yet' : data.equipment >= data.other ? 'Mostly equipment' : 'Mostly other'}</p>}
        </Kpi>
        <Kpi tone={TONE.refPink} label="Net" value={net} loading={isPending}>
          {data && <p className="text-sm font-semibold">{data.refunds > 0 ? `After ${formatINR(data.refunds)} refunds` : 'Revenue minus expenses'}</p>}
        </Kpi>
        <Kpi tone={TONE.refYellow} label="Average payment" value={data && data.payments > 0 ? formatINR(Math.round(data.collected / data.payments)) : '–'} loading={isPending}>
          {data && <p className="text-sm font-semibold">{data.payments} in this period</p>}
        </Kpi>
      </div>
    </>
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
  const rows = query.data ?? []
  const count = (st: string) => rows.filter((p) => st === 'all' || p.status === st).length
  const methods = [...new Set(rows.map((p) => p.payment_method))]
  const needle = q.trim().toLowerCase()
  const shown = rows.filter((p) =>
    (status === 'all' || p.status === status) && (method === 'all' || p.payment_method === method) &&
    (!needle || `${name(p.member_user_id)} ${p.provider_reference ?? ''}`.toLowerCase().includes(needle)))
  const paged = usePaged(shown)
  const csv = () => downloadCsv(`payments-${range.from}-to-${range.to}.csv`, [
    ['Date', 'Member', 'Amount (INR)', 'Method', 'Status', 'Reference'],
    ...shown.map((p) => [(p.paid_at ?? p.created_at).slice(0, 10), name(p.member_user_id), p.amount, p.payment_method, p.status, p.provider_reference]),
  ])

  if (query.isPending) return <ListSkeleton rows={5} label="Loading payments" />
  if (query.isError) return <p role="alert" className="text-sm">Couldn't load payments. <button onClick={() => query.refetch()} className="underline">Try again</button></p>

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
        filters={<Dropdown label="Method" value={method} onChange={setMethod} options={[{ value: 'all', label: 'All methods' }, ...methods.map((m) => ({ value: m, label: METHOD[m] ?? m }))]} />}
        action={<><p className="text-xs text-muted-foreground"><span className="font-semibold tabular-nums text-foreground">{shown.length}</span> {shown.length === 1 ? 'payment' : 'payments'}</p>{shown.length > 0 && <CsvIconAction onClick={csv} />}</>}
      />

      {shown.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] border bg-card py-12 text-center text-sm text-muted-foreground">{rows.length === 0 ? `No payments for ${label}` : 'No payments match. Try another status, method or search.'}</p>
      ) : (
        <div className={TABLE_FRAME}>
          {/* PC: the shared table. */}
          <Table className="hidden lg:table">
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
                  <TableCell><span className="flex items-center gap-3"><Avatar name={name(p.member_user_id)} /><b className="font-semibold">{name(p.member_user_id)}</b></span></TableCell>
                  <TableCell className="text-muted-foreground">{shortDate(p.paid_at ?? p.created_at)} · {shortAgo(p.paid_at ?? p.created_at)}</TableCell>
                  <TableCell>{METHOD[p.payment_method] ?? p.payment_method}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatINR(p.amount)}</TableCell>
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
          {/* Phones: the shared person row, status tag beside the name, amount under it, a ... menu (open, call, WhatsApp) at the end. */}
          <ul className="divide-y divide-dashed px-4 lg:hidden">
            {paged.rows.map((p) => (
              <li key={p.id} className="[&>*]:!px-0">
                <CompactRow
                  to={`/owner/members/${p.member_user_id}?tab=money`}
                  avatar={<Avatar name={name(p.member_user_id)} />}
                  title={name(p.member_user_id)}
                  tag={<StatusDot s={p.status} />}
                  action={
                    <RowMenu label={`Actions for ${name(p.member_user_id)}`}>
                      {(close) => (
                        <>
                          <MenuItem onClick={() => { close(); navigate(`/owner/members/${p.member_user_id}?tab=money`) }}>Open member</MenuItem>
                          <MenuItem disabled={!dialable(directory.data?.get(p.member_user_id)?.phone)} onClick={() => { close(); window.location.href = `tel:${dialable(directory.data?.get(p.member_user_id)?.phone)}` }}>Call</MenuItem>
                          <MenuItem disabled={!dialable(directory.data?.get(p.member_user_id)?.phone)} onClick={() => { close(); window.open(`https://wa.me/${dialable(directory.data?.get(p.member_user_id)?.phone)!.replace('+', '')}`, '_blank', 'noopener,noreferrer') }}>WhatsApp</MenuItem>
                        </>
                      )}
                    </RowMenu>
                  }
                  meta={`${shortDate(p.paid_at ?? p.created_at)} · ${METHOD[p.payment_method] ?? p.payment_method}`}
                  value={<Amount value={formatINR(p.amount)} />}
                />
              </li>
            ))}
          </ul>
          <div className="px-4 lg:px-6"><Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} /></div>
        </div>
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open ? formatINR(open.amount) : 'Payment'}>
        {open && (
          <dl className="grid gap-4">
            <div className="flex items-center gap-3"><Avatar name={name(open.member_user_id)} /><div><dt className="sr-only">Member</dt><dd className="font-bold">{name(open.member_user_id)}</dd><dd className="text-sm text-muted-foreground">{shortDate(open.paid_at ?? open.created_at)} · {shortAgo(open.paid_at ?? open.created_at)}</dd></div></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius-md)] bg-secondary p-3"><dt className="text-[0.8125rem] text-muted-foreground">Method</dt><dd className="mt-1 font-semibold">{METHOD[open.payment_method] ?? open.payment_method}</dd></div>
              <div className="rounded-[var(--radius-md)] bg-secondary p-3"><dt className="text-[0.8125rem] text-muted-foreground">Status</dt><dd className="mt-1"><StatusDot s={open.status} /></dd></div>
            </div>
            <div className="rounded-[var(--radius-md)] bg-secondary p-3"><dt className="text-[0.8125rem] text-muted-foreground">Reference</dt><dd className="mt-1 break-all font-semibold">{open.provider_reference ?? 'None given'}</dd></div>
            <Link to={`/owner/members/${open.member_user_id}?tab=money`} className={btn('primary', 'lg')}>Open member's payments</Link>
          </dl>
        )}
      </Sheet>
    </>
  )
}

/** New members, renewals and churn for each week or month, newest first. */
function Movement({ grain }: { grain: Grain }) {
  const query = useMovement(grain, 12)
  const rev = useRevenueSeries(grain, 12)
  const revenueOf = new Map((rev.data ?? []).map((r) => [r.bucket, Number(r.revenue)]))
  const csv = () =>
    downloadCsv(`membership-${grain}-${dateStamp()}.csv`, [
      ['Period starting', 'New members', 'Renewals', 'Memberships ended', 'Not renewed', 'Churn rate (%)', 'Revenue (INR)'],
      ...(query.data ?? []).map((m) => [m.bucket, m.new_members, m.renewals, m.ended, m.churned, m.churn_rate, revenueOf.get(m.bucket) ?? 0]),
    ])
  return (
    <>
      <QueryList skeleton={<TableSkeleton toolbar={false} phoneList cols={6} />} query={query} emptyTitle="Nothing to show yet">
        {(rows) => (
          <ListCard title="By period" actions={<CsvIconAction onClick={csv} />}>
            {[...rows].reverse().map((m) => (
              <CompactRow
                key={m.bucket}
                title={bucketLabel(m.bucket, grain)}
                meta={`${m.new_members} new · ${m.renewals} renewed · ${m.ended} ended · ${m.churned} not renewed`}
                value={<Amount value={m.churn_rate === null ? '–' : `${m.churn_rate}%`} suffix="churn" />}
              />
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}

export default function PaymentsPage() {
  const period = usePeriod()
  const rawTab = period.params.get('tab') as Tab | null
  const tab: Tab = rawTab && TABS.includes(rawTab) ? rawTab : 'payments'
  const setTab = (t: Tab) => period.update({ tab: t })
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Payments</h1>
      <PeriodPicker period={period} />
      <Accounts range={period.range} tab={tab} open={setTab} />

      {/* Charts as one bento block, each chart drawn in its tile's ink: the year's line and this month's target on
          top, then when and how people pay and a typical month. Lists below. */}
      <div className="mb-6 grid gap-[var(--tile-gap)] lg:grid-cols-4 [&>*]:min-w-0">
        <section className={`${DARK} lg:col-span-3`}>
          <h2 className="mb-2 text-lg font-extrabold">Profit by month</h2>
          <ProfitTile />
        </section>
        <section className={`${GREEN} flex flex-col`}>
          <h2 className="mb-2 text-lg font-extrabold">Target this month</h2>
          <TargetCard />
        </section>
        <section className={`${DARK} lg:col-span-2`}>
          <h2 className="mb-1 text-lg font-extrabold">How people paid</h2>
          <p className="mb-3 text-sm font-medium text-[var(--text-muted)]">{period.label}</p>
          <PeriodPayments range={period.range} />
        </section>
        <section className={`${PAPER} flex flex-col lg:col-span-2`}>
          <h2 className="mb-4 text-lg font-extrabold">When people pay · {period.label}</h2>
          <PayDotsFor range={period.range} />
        </section>
      </div>

      <div className="mb-4 overflow-x-auto">
        <FilterTabs
          label="Payments view"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'payments', label: 'Payments' },
            { id: 'expenses', label: 'Expenses' },
            { id: 'members', label: 'Members' },
          ]}
        />
      </div>
      {tab === 'payments' && <Payments range={period.range} label={period.label} />}
      {tab === 'expenses' && <ExpensesList range={period.range} label={period.label} />}
      {tab === 'members' && <Movement grain={period.kind === 'week' ? 'week' : 'month'} />}
    </>
  )
}

// Chart tiles. --ring-gap is the tile's own fill, used for the gap inside a focus ring.
const DARK = 'rounded-[var(--radius-lg)] border bg-card p-4 [--ring-gap:var(--card)]'
const GREEN = 'rounded-[var(--radius-lg)] bg-[var(--occ-low-bg)] p-4 text-[var(--occ-fg)] lg:p-4 [--ring-gap:var(--occ-low-bg)]'
const PAPER = 'rounded-[var(--radius-lg)] bg-[var(--ref-blue)] p-4 text-[var(--occ-fg)] lg:p-4 [--ring-gap:var(--ref-blue)]'

function ProfitTile() {
  const q = useFinanceMonthly(12)
  if (q.isPending) return <div aria-busy="true" aria-label="Loading chart" className="skeleton h-64 rounded-[var(--radius-md)]" />
  if (q.isError) return <p role="alert" className="text-sm text-muted-foreground">Couldn't load the chart. <button onClick={() => q.refetch()} className="underline">Try again</button></p>
  return <ProfitLine rows={q.data} />
}

/** The target for this month: the gauge when one is set, and the form to set, change or remove it, in one place. */
function TargetCard() {
  const months = useFinanceMonthly(12).data
  const thisMonth = `${todayIst().slice(0, 7)}-01`
  const cur = months?.find((m) => m.month === thisMonth)
  if (!months) return <div aria-busy="true" className="skeleton h-40 rounded-[var(--radius-md)]" />
  return (
    <>
      <div className="my-auto">
        {cur?.target ? <TickGauge collected={cur.collected} target={cur.target} /> : <p className="py-6 text-center text-sm opacity-70">No target yet</p>}
      </div>
      <div className="[&_label]:text-current [&_label]:opacity-70">
        <TargetForm key={String(cur?.target ?? '')} month={thisMonth} current={cur?.target ?? null} />
      </div>
    </>
  )
}

/** The chosen period's successful payments by method, as a donut. */
function PeriodPayments({ range }: { range: Range }) {
  const q = usePaymentsInRange(range)
  if (q.isPending) return <div aria-busy="true" className="skeleton h-40 rounded-[var(--radius-md)]" />
  if (q.isError) return <p role="alert" className="text-sm opacity-70">Couldn't load payments.</p>
  const by = new Map<string, number>()
  for (const p of q.data) if (p.status === 'SUCCESS') by.set(p.payment_method, (by.get(p.payment_method) ?? 0) + Number(p.amount))
  return <MethodDonut slices={[...by].map(([method, amount]) => ({ method, amount }))} empty="No payments in this period" />
}

/** When in the day and week people pay, as dots. */
function PayDotsFor({ range }: { range: Range }) {
  const q = usePaymentsInRange(range)
  if (q.isPending) return <div aria-busy="true" className="skeleton h-40 rounded-[var(--radius-md)]" />
  if (q.isError) return <p role="alert" className="text-sm opacity-70">Couldn't load payments.</p>
  return <PayDots payments={q.data} />
}
