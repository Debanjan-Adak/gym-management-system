import { SearchField } from '@/components/shared/SearchField'
import { useState } from 'react'
import { Link } from 'react-router'
import { Sheet } from '@/components/shared/Sheet'
import { ListSkeleton } from '@/components/shared/Skeleton'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { CsvIconAction } from '@/components/shared/ListToolbar'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { StatTile, TONE } from '@/components/shared/StatTile'
import { downloadCsv } from '@/lib/csv'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { useDirectory, useMovement, useRevenueSeries } from './api'
import { useFinanceMonthly, useFinanceSummary, usePaymentsInRange, type Range } from './finance-api'
import { ExpensesList } from './finance/ExpensesList'
import { PeriodPicker } from './finance/PeriodPicker'
import { usePeriod } from './finance/period'
import { stats, TargetForm } from './finance/ProfitChart'
import { MethodRings, PayDots, ProfitLine, TickGauge } from './finance/BentoCharts'
import { MiniBars, Spark, TileTrend } from '@/components/shared/TileCharts'
import { todayIst } from './ist'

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
  const months = useFinanceMonthly(6).data
  const v = (n: number | undefined) => (data === undefined || n === undefined ? '–' : formatINR(n))
  const revenue = v(data?.collected)
  const expenses = v(data ? data.equipment + data.other : undefined)
  const net = v(data?.net)
  const fit = [revenue, expenses, net].reduce((a, b) => (b.length > a.length ? b : a), '')
  const series = (k: 'collected' | 'expenses' | 'net') => (months && months.length > 1 ? months.map((m) => m[k]) : null)
  const col = series('collected'), exp = series('expenses'), nets = series('net')
  // Each tile chart is the last 6 months of that figure, named under it (first and current month).
  const mon = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })
  const trend = (node: React.ReactNode) => (months && months.length > 1 ? <TileTrend from={mon(months[0].month)} to={mon(months[months.length - 1].month)}>{node}</TileTrend> : undefined)
  return (
    <>
      {isError && <p role="alert" className="mb-2 text-sm text-muted-foreground">Couldn't load the totals.</p>}
      <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <StatTile
          className={TONE.success}
          label="Revenue"
          value={revenue}
          fit={fit}
          loading={isPending}
          open={tab === 'payments'}
          onOpen={() => open('payments')}
          note={data ? `${data.payments} ${data.payments === 1 ? 'payment' : 'payments'}` : undefined}
          chart={col ? trend(<Spark values={col} />) : undefined}
        />
        <StatTile
          className={TONE.accent}
          label="Expenses"
          value={expenses}
          fit={fit}
          loading={isPending}
          open={tab === 'expenses'}
          onOpen={() => open('expenses')}
          note={data ? (data.equipment + data.other === 0 ? 'None yet' : data.equipment >= data.other ? 'Mostly equipment' : 'Mostly other') : undefined}
          chart={exp ? trend(<MiniBars values={exp} className="h-10 w-[84px]" />) : undefined}
        />
        <StatTile
          label="Net"
          value={net}
          fit={fit}
          loading={isPending}
          className={TONE.paper}
          note={data ? (data.refunds > 0 ? `After ${formatINR(data.refunds)} refunds` : 'Revenue minus expenses') : undefined}
          chart={nets ? trend(<Spark values={nets} />) : undefined}
        />
        <StatTile
          label="Average payment"
          value={data && data.payments > 0 ? formatINR(Math.round(data.collected / data.payments)) : '–'}
          fit={fit}
          loading={isPending}
          className={TONE.paper}
          note={data ? `${data.payments} in this period` : undefined}
        />
      </div>
    </>
  )
}

const METHOD: Record<string, string> = { UPI: 'UPI', CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other' }
const DOT: Record<string, string> = { SUCCESS: 'var(--success)', PENDING: 'var(--warning)', FAILED: 'var(--danger)' }
type PayRow = NonNullable<ReturnType<typeof usePaymentsInRange>['data']>[number]

function StatusDot({ s }: { s: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[0.875rem] font-medium">
      <span aria-hidden="true" className="size-2 rounded-full" style={{ background: DOT[s] ?? 'var(--text-muted)' }} />
      {STATUS[s] ?? s}
    </span>
  )
}

/** The payments in the chosen period, like the Corbel orders queue: a status switch with counts, method chips and a
 *  search, then a table on PC (rows on phones). Tapping a payment opens its details. */
function Payments({ range, label }: { range: Range; label: string }) {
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
      <div className="mb-3 grid gap-3">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <FilterTabs label="Payment status" value={status} onChange={setStatus} tabs={[
              { id: 'all', label: 'All', count: count('all') },
              { id: 'SUCCESS', label: 'Paid', count: count('SUCCESS') },
              { id: 'PENDING', label: 'Pending', count: count('PENDING') },
              { id: 'FAILED', label: 'Failed', count: count('FAILED') },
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
          <SearchField value={q} onChange={setQ} label="Search payments" placeholder="Member or reference" className="min-w-0 flex-[1_1_14rem] lg:ml-auto lg:max-w-xs" />
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] border bg-card py-10 text-center text-sm text-muted-foreground">{rows.length === 0 ? `No payments for ${label}` : 'No payments match. Try another status, method or search.'}</p>
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-lg)] border bg-card">
          {/* PC: a table. */}
          <table className="hidden w-full text-left text-[0.9375rem] lg:table">
            <thead className="bg-secondary text-[0.8125rem] text-muted-foreground">
              <tr>
                <th scope="col" className="py-3 pl-6 pr-3 font-semibold">Member</th>
                <th scope="col" className="px-3 py-3 font-semibold">Date</th>
                <th scope="col" className="px-3 py-3 font-semibold">Method</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Amount</th>
                <th scope="col" className="py-3 pl-3 pr-6 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((p) => (
                <tr key={p.id} tabIndex={0} onClick={() => setOpen(p)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(p) } }}
                  className="pay-row cursor-pointer border-t border-dashed">
                  <td className="py-2.5 pl-6 pr-3"><span className="flex items-center gap-3"><Avatar name={name(p.member_user_id)} /><b className="font-semibold">{name(p.member_user_id)}</b></span></td>
                  <td className="px-3 py-2.5 text-muted-foreground">{shortDate(p.paid_at ?? p.created_at)} · {shortAgo(p.paid_at ?? p.created_at)}</td>
                  <td className="px-3 py-2.5">{METHOD[p.payment_method] ?? p.payment_method}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatINR(p.amount)}</td>
                  <td className="py-2.5 pl-3 pr-6"><StatusDot s={p.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {/* Phones: rows. */}
          <ul className="divide-y divide-dashed px-4 lg:hidden">
            {paged.rows.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => setOpen(p)} className="flex w-full items-center gap-3 bg-transparent! py-3 text-left filter-none!">
                  <Avatar name={name(p.member_user_id)} />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate font-semibold">{name(p.member_user_id)}</b>
                    <span className="block truncate text-sm text-[var(--text-muted)]">{shortDate(p.paid_at ?? p.created_at)} · {METHOD[p.payment_method] ?? p.payment_method}</span>
                  </span>
                  <span className="text-right">
                    <b className="block font-semibold tabular-nums">{formatINR(p.amount)}</b>
                    <StatusDot s={p.status} />
                  </span>
                </button>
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
            <Link to={`/owner/members/${open.member_user_id}?tab=money`} className="inline-flex h-12 items-center justify-center rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground">Open member's money</Link>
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
      <QueryList query={query} emptyTitle="Nothing to show yet">
        {(rows) => (
          <ListCard title="By period" actions={<CsvIconAction onClick={csv} />}>
            {[...rows].reverse().map((m) => (
              <CompactRow
                key={m.bucket}
                title={bucketLabel(m.bucket, grain)}
                meta={`${m.new_members} new · ${m.renewals} renewed · ${m.ended} ended · ${m.churned} not renewed`}
                value={<span className="whitespace-nowrap text-sm font-semibold tabular-nums">{m.churn_rate === null ? '–' : `${m.churn_rate}% churn`}</span>}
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
      <div className="mb-6 grid gap-[var(--tile-gap)] md:grid-flow-row-dense md:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
        <section className={`${DARK} md:col-span-2 lg:col-span-3`}>
          <h2 className="mb-2 text-lg font-extrabold">Profit by month</h2>
          <ProfitTile />
        </section>
        <section className={`${GREEN} flex flex-col`}>
          <h2 className="mb-2 text-lg font-extrabold">Target this month</h2>
          <TargetCard />
        </section>
        <section className={`${PAPER} flex flex-col md:col-span-2`}>
          <h2 className="mb-4 text-lg font-extrabold">When people pay · {period.label}</h2>
          <PeriodPayments range={period.range} view="dots" />
        </section>
        <section className={DARK}>
          <h2 className="mb-2 text-lg font-extrabold">How people paid</h2>
          <PeriodPayments range={period.range} view="rings" />
        </section>
        <section className={`${DARK} flex flex-col md:col-span-2 lg:col-span-1`}>
          <h2 className="mb-2 text-lg font-extrabold">A typical month</h2>
          <TypicalMonth />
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
const DARK = 'rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5 [--ring-gap:var(--card)]'
const GREEN = 'rounded-[var(--radius-lg)] bg-[var(--occ-low-bg)] p-4 text-[var(--occ-fg)] lg:p-5 [--ring-gap:var(--occ-low-bg)]'
const PAPER = 'rounded-[var(--radius-lg)] bg-tile-paper p-4 text-tile-paper-fg lg:p-5 [--ring-gap:var(--tile-paper)]'

function ProfitTile() {
  const q = useFinanceMonthly(12)
  if (q.isPending) return <div aria-busy="true" aria-label="Loading chart" className="skeleton h-64 rounded-[var(--radius-md)]" />
  if (q.isError) return <p role="alert" className="text-sm text-muted-foreground">Couldn't load the chart. <button onClick={() => q.refetch()} className="underline">Try again</button></p>
  return <ProfitLine rows={q.data} />
}

/** Averages over full months: collected (the figure), net and the trend. */
function TypicalMonth() {
  const months = useFinanceMonthly(12).data
  if (!months) return <div aria-busy="true" className="skeleton h-32 rounded-[var(--radius-md)]" />
  const s = stats(months, `${todayIst().slice(0, 7)}-01`)
  if (s.avgCollected === null) return <p className="my-auto text-sm text-muted-foreground">Shows after the first full month</p>
  const sign = (n: number) => (n >= 0 ? '+' : '−')
  return (
    <>
      <p className="dot-num whitespace-nowrap text-3xl leading-none">{formatINR(Math.round(s.avgCollected))}</p>
      <p className="mt-1 text-[0.8125rem] text-muted-foreground">collected, on average</p>
      <dl className="mt-auto grid gap-1 pt-4 text-[0.875rem]">
        {s.avgNet !== null && <div className="flex justify-between gap-3 border-t pt-2"><dt className="text-muted-foreground">Net</dt><dd className="font-semibold tabular-nums">{formatINR(Math.round(s.avgNet))}</dd></div>}
        {s.trend && (
          <div className="flex justify-between gap-3 border-t pt-2">
            <dt className="text-muted-foreground">Trend</dt>
            <dd className="font-semibold tabular-nums">{s.trend.pct === null ? `${sign(s.trend.perMonth)}${formatINR(Math.abs(Math.round(s.trend.perMonth)))} a month` : `${sign(s.trend.pct)}${Math.abs(s.trend.pct).toFixed(0)}%`}</dd>
          </div>
        )}
      </dl>
    </>
  )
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

/** The chosen period's payments as dots (when) or rings (how). One query, shared by both tiles. */
function PeriodPayments({ range, view }: { range: Range; view: 'dots' | 'rings' }) {
  const q = usePaymentsInRange(range)
  if (q.isPending) return <div aria-busy="true" className="skeleton h-40 rounded-[var(--radius-md)]" />
  if (q.isError) return <p role="alert" className="text-sm opacity-70">Couldn't load payments.</p>
  return view === 'dots' ? <PayDots payments={q.data} /> : <MethodRings payments={q.data} />
}
