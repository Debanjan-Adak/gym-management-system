import { hm } from './staff/day'
import type { PayrollRow, PaySettings, StaffDay } from './staff-api'

// The month's cut, row by row, by the same rules as owner_staff_payroll. The rows add up to its total_cut to the paisa.

export type CutDay = Pick<StaffDay, 'work_date' | 'scheduled' | 'state' | 'bad_day' | 'is_late' | 'is_early' | 'is_short' | 'late_minutes' | 'early_minutes' | 'short_minutes'>
export type CutMonth = Pick<PayrollRow, 'monthly_salary' | 'cut_mode' | 'cut_percent' | 'flat_after_count' | 'working_days' | 'bad_days' | 'total_cut'>
export type CutRules = Pick<PaySettings, 'count_late' | 'count_early' | 'count_short' | 'count_absent' | 'absent_mode'>
export type CutRow = { date: string | null; reason: string; /** Null when the rule is monthly: this day has no amount of its own. */ amount: number | null; without?: string }

const paise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })
const whole = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
export const exactINR = (n: number) => (Math.round(Number(n) * 100) % 100 === 0 ? whole : paise).format(Number(n))

function reason(d: CutDay, r: CutRules) {
  if (d.state === 'ABSENT') return 'Absent'
  return [
    r.count_late && d.is_late && `Late by ${hm(d.late_minutes)}`,
    r.count_early && d.is_early && `Left ${hm(d.early_minutes)} early`,
    r.count_short && d.is_short && `${hm(d.short_minutes)} short`,
  ].filter(Boolean).join(', ') || 'Bad day'
}

export function splitCuts(m: CutMonth, days: CutDay[], r: CutRules): CutRow[] {
  const salary = Number(m.monthly_salary)
  const pct = Number(m.cut_percent) / 100
  const dayPay = m.working_days > 0 ? salary / m.working_days : 0
  const flat = m.cut_mode === 'FLAT_AFTER_N'
  const rows: CutRow[] = []
  for (const d of [...days].sort((a, b) => a.work_date.localeCompare(b.work_date))) {
    if (d.state === 'ABSENT' && r.count_absent && r.absent_mode === 'FULL_DAY') rows.push({ date: d.work_date, reason: 'Absent', amount: dayPay })
    else if (d.bad_day && d.scheduled) {
      rows.push(flat
        ? { date: d.work_date, reason: reason(d, r), amount: null, without: m.bad_days > m.flat_after_count ? 'In the monthly cut' : `No cut, ${m.flat_after_count} allowed` }
        : { date: d.work_date, reason: reason(d, r), amount: pct * (m.cut_mode === 'MONTH_PCT' ? salary : dayPay) })
    }
  }
  if (flat && m.bad_days > m.flat_after_count) {
    rows.push({ date: null, reason: `More than ${m.flat_after_count} bad ${m.flat_after_count === 1 ? 'day' : 'days'}: ${Number(m.cut_percent)}% of the salary, once`, amount: pct * salary })
  }

  // Round the running total, not each row, so paise never drift; the total itself is the database's.
  const target = Math.round(Number(m.total_cut) * 100)
  let exact = 0
  let shown = 0
  const priced = rows.filter((row) => row.amount !== null)
  for (const row of priced) {
    exact += row.amount! * 100
    const upTo = Math.round(exact)
    row.amount = (upTo - shown) / 100
    shown = upTo
  }
  const rest = target - shown
  if (rest !== 0 && priced.length && Math.abs(rest) <= 2) {
    const last = priced[priced.length - 1]
    last.amount = Math.round(last.amount! * 100 + rest) / 100
  } else if (rest !== 0) {
    rows.push({ date: null, reason: shown > salary * 100 ? 'Cuts stop at the salary' : 'Other cut', amount: rest / 100 })
  }
  return rows
}
