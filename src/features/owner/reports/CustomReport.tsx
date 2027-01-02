import { ReportControls } from './ReportControls'
import { useState } from 'react'
import { CheckField } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { formatDate, formatINR } from '@/lib/format'
import { useDirectory } from '../api'
import { useAttendanceDaily, useExpenseList, useMembershipsInRange, usePaymentsInRange, type Range } from '../finance-api'
import { PeriodDates, PeriodMenu } from '../finance/PeriodPicker'
import { usePeriod } from '../finance/period'
import { Loading, ReportTable, type Column } from './ReportTable'

type Dataset = 'payments' | 'expenses' | 'attendance' | 'memberships'
type Row = Record<string, string | number | null>
type Col = { key: string; label: string; num?: boolean; money?: boolean; date?: boolean }

const COLUMNS: Record<Dataset, Col[]> = {
  payments: [
    { key: 'date', label: 'Date', date: true },
    { key: 'member', label: 'Member' },
    { key: 'amount', label: 'Amount (INR)', num: true, money: true },
    { key: 'method', label: 'Method' },
    { key: 'status', label: 'Status' },
    { key: 'reference', label: 'Reference' },
  ],
  expenses: [
    { key: 'date', label: 'Date', date: true },
    { key: 'type', label: 'Type' },
    { key: 'what', label: 'What' },
    { key: 'equipment', label: 'Equipment' },
    { key: 'amount', label: 'Amount (INR)', num: true, money: true },
    { key: 'note', label: 'Note' },
  ],
  attendance: [
    { key: 'date', label: 'Date', date: true },
    { key: 'visits', label: 'Visits', num: true },
    { key: 'members', label: 'Members who came', num: true },
  ],
  memberships: [
    { key: 'start', label: 'Start', date: true },
    { key: 'end', label: 'End', date: true },
    { key: 'member', label: 'Member' },
    { key: 'plan', label: 'Plan' },
    { key: 'price', label: 'Price (INR)', num: true, money: true },
    { key: 'discount', label: 'Discount (INR)', num: true, money: true },
    { key: 'paid', label: 'Final amount (INR)', num: true, money: true },
    { key: 'status', label: 'Status' },
  ],
}

const WORD: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other', SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed', ACTIVE: 'Active', EXPIRED: 'Expired', CANCELLED: 'Cancelled' }
const SOURCE = { EXPENSE: 'Expense', EQUIPMENT_COST: 'Equipment', REPAIR: 'Repair' } as const

/** Each dataset's rows as plain records, so the same picker, preview and CSV work for all of them. */
function useDataset(dataset: Dataset, range: Range) {
  const directory = useDirectory()
  const name = (id: string) => directory.data?.get(id)?.full_name ?? directory.data?.get(id)?.email ?? 'Member'
  // Only the chosen dataset is fetched.
  const payments = usePaymentsInRange(range, dataset === 'payments')
  const expenses = useExpenseList(range, dataset === 'expenses')
  const attendance = useAttendanceDaily(range, dataset === 'attendance')
  const memberships = useMembershipsInRange(range, dataset === 'memberships')
  const q = { payments, expenses, attendance, memberships }[dataset]
  let rows: Row[] = []
  if (dataset === 'payments' && payments.data)
    rows = payments.data.map((p) => ({ date: (p.paid_at ?? p.created_at).slice(0, 10), member: name(p.member_user_id), amount: Number(p.amount), method: p.payment_method, status: p.status, reference: p.provider_reference }))
  if (dataset === 'expenses' && expenses.data)
    rows = expenses.data.map((e) => ({ date: e.incurred_on, type: SOURCE[e.source], what: e.category, equipment: e.equipment_name, amount: e.amount, note: e.note }))
  if (dataset === 'attendance' && attendance.data) rows = attendance.data.map((a) => ({ date: a.day, visits: a.visits, members: a.members_visited }))
  if (dataset === 'memberships' && memberships.data)
    rows = memberships.data.map((s) => ({ start: s.start_date, end: s.end_date, member: name(s.member_user_id), plan: s.plan_name_snapshot, price: Number(s.price_at_purchase), discount: Number(s.discount_amount), paid: s.final_amount === null ? null : Number(s.final_amount), status: s.status }))
  return { q, rows }
}

/** Pick a dataset, a date range and the columns; see a preview; download it as CSV. Built in the browser. */
export function CustomReport() {
  const period = usePeriod()
  const [dataset, setDataset] = useState<Dataset>('payments')
  const [hidden, setHidden] = useState<Record<Dataset, string[]>>({ payments: [], expenses: [], attendance: [], memberships: [] })
  const { q, rows } = useDataset(dataset, period.range)
  const all = COLUMNS[dataset]
  const chosen = all.filter((c) => !hidden[dataset].includes(c.key))
  const toggle = (key: string) =>
    setHidden((h) => ({ ...h, [dataset]: h[dataset].includes(key) ? h[dataset].filter((k) => k !== key) : [...h[dataset], key] }))
  const columns: Column<Row>[] = chosen.map((c) => ({
    key: c.key,
    label: c.label,
    num: c.num,
    owed: dataset === 'expenses' && c.money,
    csv: (r) => r[c.key],
    show: (r) => {
      const v = r[c.key]
      if (v === null || v === undefined) return ''
      // A pending or failed payment is not money in, so not green.
      if (c.money) return dataset === 'payments' && r.status !== 'SUCCESS' ? <span>{formatINR(Number(v))}</span> : formatINR(Number(v))
      if (c.key === 'method' || c.key === 'status') return WORD[String(v)] ?? String(v)
      if (c.date) return formatDate(`${v}T00:00:00+05:30`)
      return String(v)
    },
  }))
  return (
    <>
      <ReportControls>
      <div className="max-w-full overflow-x-auto">
        <FilterTabs
          label="Dataset"
          value={dataset}
          onChange={setDataset}
          tabs={[
            { id: 'payments', label: 'Payments' },
            { id: 'expenses', label: 'Expenses' },
            { id: 'attendance', label: 'Visits' },
            { id: 'memberships', label: 'Memberships' },
          ]}
        />
      </div>
      <PeriodMenu period={period} />
      <PeriodDates period={period} />
      </ReportControls>
      <div role="group" aria-label="Columns" className="kit-tone-ink kit-card mb-4 rounded-[var(--radius-lg)] p-4">
        <h2 className="mb-1 text-lg font-extrabold">Columns</h2>
        <div className="grid grid-cols-2 gap-x-4 lg:grid-cols-4">
          {all.map((c) => (
            <CheckField key={c.key} label={c.label} checked={!hidden[dataset].includes(c.key)} onChange={() => toggle(c.key)} />
          ))}
        </div>
      </div>
      <Loading q={q}>
        {() =>
          chosen.length === 0 ? (
            <p className="text-base text-muted-foreground">Pick at least one column.</p>
          ) : (
            <ReportTable title="Preview" columns={columns} rows={rows} filename={`${dataset}-${period.range.from}-to-${period.range.to}.csv`} empty={`Nothing for ${period.label}`} />
          )
        }
      </Loading>
    </>
  )
}
