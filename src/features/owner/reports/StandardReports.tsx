import { Money, Wallet, UsersThree, UserPlus } from '@phosphor-icons/react'
import { useState, type ReactNode } from 'react'
import { Block, PieSplit, PillBars } from '@/components/kit'
import { Trend } from '@/components/shared/Trend'
import { CsvButton } from '@/components/shared/ListToolbar'
import { downloadCsv } from '@/lib/csv'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { formatDate, formatINR, isMoney } from '@/lib/format'
import { useDirectory } from '../api'
import { useAdmissions, useCollectionByMethod, useDailySnapshot, useFinanceMonthly, usePaymentsInRange, useRetention } from '../finance-api'
import { addDays, todayIst } from '../ist'
import { PeriodDates, PeriodMenu } from '../finance/PeriodPicker'
import { rangeLabel, usePeriod } from '../finance/period'
import { ProfitChart, stats } from '../finance/ProfitChart'
import { Loading, ReportTable, type Column } from './ReportTable'
import { dayName } from '@/components/shared/day-strip'
import { btn } from '@/components/shared/styles'
import { useDayParam } from '../use-day'
import { ReportControls } from './ReportControls'

const monthShort = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })
const monthLong = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const METHOD: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other' }

const dayFit = (r: { collected: number; expenses: number; refunds: number }) => [formatINR(r.collected), formatINR(r.expenses), formatINR(r.refunds), '000'].reduce((x, y) => (y.length > x.length ? y : x))

/** One day: visits, money in, refunds, new memberships and expenses. Counts only. */
export function DailyReport() {
  const { date, today, setDate } = useDayParam()
  const q = useDailySnapshot(date)
  const r = q.data
  return (
    <>
      <ReportControls>
        <h2 aria-live="polite" className="flex min-h-11 items-center text-lg font-extrabold">{dayName(date, today)}</h2>
        {date !== today && <button type="button" onClick={() => setDate(today)} className={btn('secondary', 'sm')}>Today</button>}
      </ReportControls>
      <Loading q={q}>
        {() =>
          !r ? (
            <p className="text-base text-muted-foreground">Nothing for this day.</p>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
                <Block tone="money" icon={Money} label="Collected" figure={formatINR(r.collected)} fit={dayFit(r)} note={`${r.payments} ${r.payments === 1 ? 'payment' : 'payments'}`} />
                {([
                  ['Visits', String(r.visits)],
                  ['Members', String(r.members_visited)],
                  ['New plans', String(r.new_memberships)],
                  ['Expenses', formatINR(r.expenses)],
                  ['Refunds', formatINR(r.refunds)],
                ] as const).map(([label, value]) => (
                  <Block key={label} tone="ink" owed={isMoney(value)} label={label} figure={value} fit={dayFit(r)} />
                ))}
              </div>
              <CsvButton onClick={() => downloadCsv(`daily-${r.day}.csv`, [
                ['Item', 'Value'],
                ['Date', r.day], ['Visits', r.visits], ['Members who came', r.members_visited], ['Collected (INR)', r.collected],
                ['Payments', r.payments], ['Refunds (INR)', r.refunds], ['New memberships', r.new_memberships], ['Expenses (INR)', r.expenses],
              ])} />
            </>
          )
        }
      </Loading>
    </>
  )
}

/** Money collected in a range, by payment method, then every payment. */
export function CollectionReport() {
  const period = usePeriod()
  const byMethod = useCollectionByMethod(period.range)
  const payments = usePaymentsInRange(period.range)
  const directory = useDirectory()
  const name = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'
  const stamp = `${period.range.from}-to-${period.range.to}`
  type M = NonNullable<typeof byMethod.data>[number]
  type P = NonNullable<typeof payments.data>[number]
  const methodCols: Column<M>[] = [
    { key: 'm', label: 'Method', csv: (r) => METHOD[r.payment_method] ?? r.payment_method },
    { key: 'n', label: 'Payments', csv: (r) => r.payments, num: true },
    { key: 'c', label: 'Collected (INR)', csv: (r) => r.collected, show: (r) => formatINR(r.collected), num: true },
    { key: 'r', label: 'Refunded (INR)', csv: (r) => r.refunded, show: (r) => formatINR(r.refunded), num: true, owed: true },
    { key: 't', label: 'Net (INR)', csv: (r) => r.net, show: (r) => formatINR(r.net), num: true },
  ]
  const payCols: Column<P>[] = [
    { key: 'w', label: 'Member', csv: (p) => name(p.member_user_id) },
    { key: 'd', label: 'Date', csv: (p) => (p.paid_at ?? p.created_at).slice(0, 10), show: (p) => formatDate(p.paid_at ?? p.created_at) },
    { key: 'a', label: 'Amount (INR)', csv: (p) => p.amount, show: (p) => (p.status === 'SUCCESS' ? formatINR(Number(p.amount)) : <span>{formatINR(Number(p.amount))}</span>), num: true },
    { key: 'm', label: 'Method', csv: (p) => METHOD[p.payment_method] ?? p.payment_method },
    { key: 's', label: 'Status', csv: (p) => p.status, show: (p) => ({ SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' })[p.status as string] ?? p.status },
    { key: 'r', label: 'Reference', csv: (p) => p.provider_reference },
  ]
  return (
    <>
      <ReportControls><PeriodMenu period={period} /><PeriodDates period={period} /></ReportControls>
      <div className="flex flex-col gap-4">
        <Loading q={byMethod}>
          {() => (
            <>
              {byMethod.data!.length > 0 && (
                <Block size="wide" icon={Wallet} label="By method"
                  note={byMethod.data!.some((x) => x.collected > 0) ? undefined : 'No payments yet'}
                  visual={byMethod.data!.some((x) => x.collected > 0)
                    ? <PieSplit label="Collected by method" format={formatINR} slices={byMethod.data!.map((x) => ({ label: METHOD[x.payment_method] ?? x.payment_method, value: x.collected }))} />
                    : undefined} />
              )}
              <ReportTable title="Methods" columns={methodCols} rows={byMethod.data!} filename={`collection-by-method-${stamp}.csv`} empty={`No payments for ${period.label}`} />
            </>
          )}
        </Loading>
        <Loading q={payments}>
          {() => <ReportTable title="Payments" columns={payCols} rows={payments.data!} filename={`payments-${stamp}.csv`} empty={`No payments for ${period.label}`} />}
        </Loading>
      </div>
    </>
  )
}

/** A month's averages and the trend, from full months only. Only the figures that exist yet. */
function Averages({ rows }: { rows: Parameters<typeof stats>[0] }) {
  const s = stats(rows, `${todayIst().slice(0, 7)}-01`)
  const way = (n: number) => (n > 0 ? 'up' : n < 0 ? 'down' : 'level')
  const said = (n: number) => (n > 0 ? 'Up' : n < 0 ? 'Down' : 'Level')
  const items: { label: string; value: string; note?: ReactNode }[] = []
  if (s.avgCollected !== null) items.push({ label: 'Average collected', value: formatINR(Math.round(s.avgCollected)) })
  if (s.avgNet !== null) items.push({ label: 'Average profit', value: formatINR(Math.round(s.avgNet)) })
  if (s.trend) {
    const { pct, perMonth } = s.trend
    if (pct !== null) {
      const n = Math.round(pct)
      items.push({ label: 'Trend', value: `${Math.abs(n)}%`, note: <Trend direction={way(n)} label={`${said(n)} on the three months before`} /> })
    }
    const n = Math.round(perMonth)
    items.push({ label: 'Each month', value: formatINR(Math.abs(n)), note: <Trend direction={way(n)} label={`${said(n)} each month`} /> })
  }
  if (!items.length) return null
  const fit = items.reduce((a, b) => (b.value.length > a.length ? b.value : a), '')
  return (
    <div className="flex flex-wrap gap-[var(--tile-gap)] [&>*]:flex-1 [&>*]:basis-36">
      {items.map((i) => <Block key={i.label} tone={isMoney(i.value) ? 'money' : 'ink'} label={i.label} figure={i.value} fit={fit} note={i.note} />)}
    </div>
  )
}

/** Month by month: collected, refunds, expenses, net and target. */
export function RevenueReport() {
  const [months, setMonths] = useState<'6' | '12' | '24'>('12')
  const q = useFinanceMonthly(Number(months))
  type R = NonNullable<typeof q.data>[number]
  const cols: Column<R>[] = [
    { key: 'm', label: 'Month', csv: (r) => r.month.slice(0, 7), show: (r) => monthLong(r.month) },
    { key: 'c', label: 'Collected (INR)', csv: (r) => r.collected, show: (r) => formatINR(r.collected), num: true, brief: 'line' },
    { key: 'r', label: 'Refunds (INR)', csv: (r) => r.refunds, show: (r) => formatINR(r.refunds), num: true, owed: true },
    { key: 'e', label: 'Expenses (INR)', csv: (r) => r.expenses, show: (r) => formatINR(r.expenses), num: true, owed: true },
    { key: 'n', label: 'Net (INR)', csv: (r) => r.net, show: (r) => formatINR(r.net), num: true, brief: 'end' },
    // A goal, not money that came in: handed on as a span so it is not green.
    { key: 't', label: 'Target (INR)', csv: (r) => r.target, show: (r) => (r.target === null ? '–' : <span>{formatINR(r.target)}</span>), num: true },
  ]
  return (
    <>
      <ReportControls>
        <FilterTabs label="Months" value={months} onChange={setMonths} tabs={[{ id: '6', label: '6 months' }, { id: '12', label: '1 year' }, { id: '24', label: '2 years' }]} />
      </ReportControls>
      <div className="mb-4 flex flex-col gap-[var(--tile-gap)]">
        <ProfitChart months={Number(months)} />
        {q.data && <Averages rows={q.data} />}
      </div>
      <Loading q={q}>{() => <ReportTable title="By month" columns={cols} rows={[...q.data!].reverse()} filename={`revenue-${months}-months-${todayIst()}.csv`} />}</Loading>
    </>
  )
}

/** Of the members active on the 1st of each month, how many were still active at its end. */
export function RetentionReport() {
  const [months, setMonths] = useState<'3' | '6' | '12'>('6')
  const q = useRetention(Number(months))
  type R = NonNullable<typeof q.data>[number]
  const cols: Column<R>[] = [
    { key: 'm', label: 'Month', csv: (r) => r.month.slice(0, 7), show: (r) => monthLong(r.month) },
    { key: 's', label: 'Active at start', csv: (r) => r.active_start, num: true },
    { key: 'e', label: 'Active at end', csv: (r) => r.active_end, num: true },
    { key: 'k', label: 'Stayed', csv: (r) => r.retained, num: true },
    { key: 'p', label: 'Stayed (%)', csv: (r) => r.retention_rate, show: (r) => (r.retention_rate === null ? '–' : `${r.retention_rate}%`), num: true },
  ]
  return (
    <>
      <ReportControls>
        <FilterTabs label="Months" value={months} onChange={setMonths} tabs={[{ id: '3', label: '3 months' }, { id: '6', label: '6 months' }, { id: '12', label: '12 months' }]} />
      </ReportControls>
      <Loading q={q}>
        {() => {
          const last = q.data![q.data!.length - 1]
          return (
            <div className="flex flex-col gap-4">
              {last && (
                <Block tone="pink" size="wide" icon={UsersThree} label="Stayed" figure={last.retention_rate === null ? '–' : `${last.retention_rate}%`} note={monthLong(last.month)}
                  visual={<PillBars caption="Stayed by month" format={(v) => `${v}%`} data={q.data!.map((r) => ({ label: monthShort(r.month), value: r.retention_rate }))} />} />
              )}
              <ReportTable title="Retention" columns={cols} rows={[...q.data!].reverse()} filename={`retention-${months}-months-${todayIst()}.csv`} />
            </div>
          )
        }}
      </Loading>
    </>
  )
}

/** New member registrations, approvals and first memberships per week or month. */
export function AdmissionsReport() {
  const [grain, setGrain] = useState<'week' | 'month'>('month')
  const q = useAdmissions(grain, 12)
  type R = NonNullable<typeof q.data>[number]
  const label = (iso: string) => (grain === 'month' ? monthLong(iso) : rangeLabel({ from: iso, to: addDays(iso, 6) }, false))
  const cols: Column<R>[] = [
    { key: 'b', label: grain === 'month' ? 'Month' : 'Week', csv: (r) => r.bucket, show: (r) => label(r.bucket) },
    { key: 'r', label: 'Registration forms', csv: (r) => r.registrations, num: true },
    { key: 'a', label: 'Approved', csv: (r) => r.approved, num: true },
    { key: 'f', label: 'First memberships', csv: (r) => r.first_memberships, num: true },
  ]
  return (
    <>
      <ReportControls>
        <FilterTabs label="Group by" value={grain} onChange={setGrain} tabs={[{ id: 'week', label: 'Weekly' }, { id: 'month', label: 'Monthly' }]} />
      </ReportControls>
      <Loading q={q}>
        {() => {
          const last = q.data![q.data!.length - 1]
          return (
            <div className="flex flex-col gap-4">
              {last && (
                <Block tone="lilac" size="wide" icon={UserPlus} label="First plans" figure={String(last.first_memberships)} note={label(last.bucket)}
                  visual={<PillBars caption="First plans" data={q.data!.map((r) => ({ label: grain === 'month' ? monthShort(r.bucket) : String(Number(r.bucket.slice(8, 10))), value: r.first_memberships }))} />} />
              )}
              <ReportTable title="Admissions" columns={cols} rows={[...q.data!].reverse()} filename={`admissions-${grain}-${todayIst()}.csv`} />
            </div>
          )
        }}
      </Loading>
    </>
  )
}
