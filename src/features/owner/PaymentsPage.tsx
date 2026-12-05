import { CsvIconAction } from '@/components/shared/ListToolbar'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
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
import { ProfitChart } from './finance/ProfitChart'
import { MethodDonut, PayHeatmap, TargetGauge } from './finance/MoneyCharts'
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

/** Money in and out for the chosen range. Revenue and Expenses open their lists below. */
function Accounts({ range, tab, open }: { range: Range; tab: Tab; open: (t: Tab) => void }) {
  const { data, isError } = useFinanceSummary(range)
  const v = (n: number | undefined) => (data === undefined || n === undefined ? '–' : formatINR(n))
  const revenue = v(data?.collected)
  const expenses = v(data ? data.equipment + data.other : undefined)
  const net = v(data?.net)
  const fit = [revenue, expenses, net].reduce((a, b) => (b.length > a.length ? b : a), '')
  return (
    <>
      {isError && <p role="alert" className="mb-2 text-sm text-muted-foreground">Couldn't load the totals.</p>}
      <div className="tile-grid mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
        <StatTile
          className={TONE.success}
          label="Revenue"
          value={revenue}
          fit={fit}
          open={tab === 'payments'}
          onOpen={() => open('payments')}
          note={data ? `${data.payments} ${data.payments === 1 ? 'payment' : 'payments'}` : undefined}
        />
        <StatTile
          className={TONE.accent}
          label="Expenses"
          value={expenses}
          fit={fit}
          open={tab === 'expenses'}
          onOpen={() => open('expenses')}
          note={data ? (data.equipment + data.other === 0 ? 'None yet' : data.equipment >= data.other ? `Mostly equipment` : `Mostly other`) : undefined}
        />
        <StatTile
          label="Net"
          value={net}
          fit={fit}
          className={`col-span-2 lg:col-span-1 ${TONE.paper}`}
          note={data ? (data.refunds > 0 ? `Revenue minus ${formatINR(data.refunds)} refunds and expenses` : 'Revenue minus expenses') : undefined}
        />
      </div>
    </>
  )
}

function Payments({ range, label }: { range: Range; label: string }) {
  const query = usePaymentsInRange(range)
  const directory = useDirectory()
  const name = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'
  return (
    <QueryList query={query} emptyTitle={`No payments for ${label}`}>
      {(rows) => (
        <>
          <ListCard
            title="Payments"
            subtitle={`${formatINR(rows.reduce((sum, p) => sum + Number(p.amount), 0))} · ${rows.length} ${rows.length === 1 ? 'payment' : 'payments'}`}
            actions={<CsvIconAction onClick={() =>
                downloadCsv(`payments-${range.from}-to-${range.to}.csv`, [
                  ['Date', 'Member', 'Amount (INR)', 'Method', 'Status', 'Reference'],
                  ...rows.map((p) => [(p.paid_at ?? p.created_at).slice(0, 10), name(p.member_user_id), p.amount, p.payment_method, p.status, p.provider_reference]),
                ])
            } />}
          >
            {rows.map((p) => {
              const when = p.paid_at ?? p.created_at
              return (
                <CompactRow
                  key={p.id}
                  avatar={<Avatar name={name(p.member_user_id)} />}
                  title={name(p.member_user_id)}
                  tag={p.status === 'SUCCESS' ? undefined : <RowTag tone={p.status === 'FAILED' ? 'warn' : 'neutral'}>{STATUS[p.status] ?? p.status}</RowTag>}
                  meta={`${shortDate(when)} · ${p.payment_method.replace('_', ' ').toLowerCase()} · ${shortAgo(when)}`}
                  value={<span className="whitespace-nowrap text-sm font-semibold tabular-nums">{formatINR(p.amount)}</span>}
                />
              )
            })}
          </ListCard>
        </>
      )}
    </QueryList>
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

      {/* Money at a glance, Corbel-style: the revenue chart and the target gauge, then when and how people pay. */}
      <div className="mt-8 grid gap-[var(--tile-gap)] lg:grid-cols-3 [&>*]:min-w-0">
        <section className="rounded-[var(--radius-lg)] border bg-card p-4 lg:col-span-2 lg:p-5">
          <h2 className="mb-1 text-lg font-extrabold">Profit by month</h2>
          <ProfitChart />
        </section>
        <section className="flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <h2 className="mb-4 text-lg font-extrabold">Target this month</h2>
          <div className="my-auto"><TargetCard /></div>
        </section>
        <section className="rounded-[var(--radius-lg)] border bg-card p-4 lg:col-span-2 lg:p-5">
          <h2 className="mb-4 text-lg font-extrabold">When people pay · {period.label}</h2>
          <PeriodPayments range={period.range} view="heatmap" />
        </section>
        <section className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <h2 className="mb-4 text-lg font-extrabold">How people paid</h2>
          <PeriodPayments range={period.range} view="donut" />
        </section>
      </div>
    </>
  )
}

/** The target gauge for this month; without a target, where to set one. */
function TargetCard() {
  const months = useFinanceMonthly(12).data
  const thisMonth = `${todayIst().slice(0, 7)}-01`
  const cur = months?.find((m) => m.month === thisMonth)
  if (!months) return <div aria-busy="true" className="skeleton h-40 rounded-[var(--radius-md)]" />
  if (!cur?.target) return <p className="py-8 text-center text-sm text-muted-foreground">No target set. Set one under Profit by month.</p>
  return <TargetGauge collected={cur.collected} target={cur.target} />
}

/** The chosen period's payments as the heatmap (when) or the donut (how). One query, shared by both cards. */
function PeriodPayments({ range, view }: { range: Range; view: 'heatmap' | 'donut' }) {
  const q = usePaymentsInRange(range)
  if (q.isPending) return <div aria-busy="true" className="skeleton h-40 rounded-[var(--radius-md)]" />
  if (q.isError) return <p role="alert" className="text-sm text-muted-foreground">Couldn't load payments.</p>
  return view === 'heatmap' ? <PayHeatmap payments={q.data} /> : <MethodDonut payments={q.data} />
}
