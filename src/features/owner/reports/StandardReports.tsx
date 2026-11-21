import { useState } from 'react'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { formatDate, formatINR } from '@/lib/format'
import { useDirectory } from '../api'
import { useAdmissions, useCollectionByMethod, useDailySnapshot, useFinanceMonthly, usePaymentsInRange, useRetention } from '../finance-api'
import { addDays, todayIst } from '../ist'
import { PeriodPicker } from '../finance/PeriodPicker'
import { rangeLabel, usePeriod } from '../finance/period'
import { ProfitChart } from '../finance/ProfitChart'
import { Loading, ReportTable, type Column } from './ReportTable'

const monthLong = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const METHOD: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other' }
const dateInput = 'h-12 rounded-md border border-[var(--border-strong)] bg-background px-3 text-base text-foreground'

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--radius-lg)] border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-dot text-3xl leading-none">{value}</p>
    </div>
  )
}

/** One day: visits, money in, refunds, new memberships and expenses. Counts only. */
export function DailyReport() {
  const [date, setDate] = useState(todayIst())
  const q = useDailySnapshot(date)
  const r = q.data
  return (
    <>
      <label className="mb-4 flex max-w-xs flex-col gap-1.5 text-sm text-muted-foreground">
        Day
        <input type="date" className={dateInput} value={date} max={todayIst()} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </label>
      <Loading q={q}>
        {() =>
          !r ? (
            <p className="text-sm text-muted-foreground">Nothing for this day.</p>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
                <Stat label="Visits" value={String(r.visits)} />
                <Stat label="Members who came" value={String(r.members_visited)} />
                <Stat label="Collected" value={formatINR(r.collected)} />
                <Stat label="Payments" value={String(r.payments)} />
                <Stat label="Refunds" value={formatINR(r.refunds)} />
                <Stat label="New memberships" value={String(r.new_memberships)} />
                <Stat label="Expenses" value={formatINR(r.expenses)} />
              </div>
              <ReportTable
                columns={[
                  { key: 'k', label: 'Item', csv: (x: [string, string | number]) => x[0] },
                  { key: 'v', label: 'Value', csv: (x: [string, string | number]) => x[1], num: true },
                ]}
                rows={[
                  ['Date', r.day],
                  ['Visits', r.visits],
                  ['Members who came', r.members_visited],
                  ['Collected (INR)', r.collected],
                  ['Payments', r.payments],
                  ['Refunds (INR)', r.refunds],
                  ['New memberships', r.new_memberships],
                  ['Expenses (INR)', r.expenses],
                ]}
                filename={`daily-${r.day}.csv`}
              />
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
    { key: 'r', label: 'Refunded (INR)', csv: (r) => r.refunded, show: (r) => formatINR(r.refunded), num: true },
    { key: 't', label: 'Net (INR)', csv: (r) => r.net, show: (r) => formatINR(r.net), num: true },
  ]
  const payCols: Column<P>[] = [
    { key: 'd', label: 'Date', csv: (p) => (p.paid_at ?? p.created_at).slice(0, 10), show: (p) => formatDate(p.paid_at ?? p.created_at) },
    { key: 'w', label: 'Member', csv: (p) => name(p.member_user_id) },
    { key: 'a', label: 'Amount (INR)', csv: (p) => p.amount, show: (p) => formatINR(Number(p.amount)), num: true },
    { key: 'm', label: 'Method', csv: (p) => METHOD[p.payment_method] ?? p.payment_method },
    { key: 's', label: 'Status', csv: (p) => p.status },
    { key: 'r', label: 'Reference', csv: (p) => p.provider_reference },
  ]
  return (
    <>
      <PeriodPicker period={period} />
      <div className="flex flex-col gap-4">
        <Loading q={byMethod}>
          {() => <ReportTable title="By payment method" columns={methodCols} rows={byMethod.data!} filename={`collection-by-method-${stamp}.csv`} empty={`No payments for ${period.label}`} />}
        </Loading>
        <Loading q={payments}>
          {() => <ReportTable title="Payments" columns={payCols} rows={payments.data!} filename={`payments-${stamp}.csv`} limit={200} empty={`No payments for ${period.label}`} />}
        </Loading>
      </div>
    </>
  )
}

/** Month by month: collected, refunds, expenses, net and target. */
export function RevenueReport() {
  const [months, setMonths] = useState<'6' | '12' | '24'>('12')
  const q = useFinanceMonthly(Number(months))
  type R = NonNullable<typeof q.data>[number]
  const cols: Column<R>[] = [
    { key: 'm', label: 'Month', csv: (r) => r.month.slice(0, 7), show: (r) => monthLong(r.month) },
    { key: 'c', label: 'Collected (INR)', csv: (r) => r.collected, show: (r) => formatINR(r.collected), num: true },
    { key: 'r', label: 'Refunds (INR)', csv: (r) => r.refunds, show: (r) => formatINR(r.refunds), num: true },
    { key: 'e', label: 'Expenses (INR)', csv: (r) => r.expenses, show: (r) => formatINR(r.expenses), num: true },
    { key: 'n', label: 'Net (INR)', csv: (r) => r.net, show: (r) => formatINR(r.net), num: true },
    { key: 't', label: 'Target (INR)', csv: (r) => r.target, show: (r) => (r.target === null ? 'n/a' : formatINR(r.target)), num: true },
  ]
  return (
    <>
      <div className="mb-4">
        <FilterTabs label="Months" value={months} onChange={setMonths} tabs={[{ id: '6', label: '6 months' }, { id: '12', label: '12 months' }, { id: '24', label: '24 months' }]} />
      </div>
      <section className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
        <ProfitChart months={Number(months)} />
      </section>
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
    { key: 'p', label: 'Stayed (%)', csv: (r) => r.retention_rate, show: (r) => (r.retention_rate === null ? 'n/a' : `${r.retention_rate}%`), num: true },
  ]
  return (
    <>
      <div className="mb-4">
        <FilterTabs label="Months" value={months} onChange={setMonths} tabs={[{ id: '3', label: '3 months' }, { id: '6', label: '6 months' }, { id: '12', label: '12 months' }]} />
      </div>
      <p className="mb-3 text-sm text-muted-foreground">Stayed: members with a membership on the 1st who still had one at the end of the month (or today).</p>
      <Loading q={q}>{() => <ReportTable title="Retention" columns={cols} rows={[...q.data!].reverse()} filename={`retention-${months}-months-${todayIst()}.csv`} />}</Loading>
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
      <div className="mb-4">
        <FilterTabs label="Group by" value={grain} onChange={setGrain} tabs={[{ id: 'week', label: 'Weekly' }, { id: 'month', label: 'Monthly' }]} />
      </div>
      <Loading q={q}>{() => <ReportTable title="Admissions" columns={cols} rows={[...q.data!].reverse()} filename={`admissions-${grain}-${todayIst()}.csv`} />}</Loading>
    </>
  )
}
