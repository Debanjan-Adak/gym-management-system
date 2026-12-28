import type { ExpenseSource } from './finance-api'

type Spent = { category: string; amount: number; source: ExpenseSource }
export type Slice = { label: string; value: number; names: string[] }

export const OTHER = 'Everything else'
/** Machine purchases and repairs read as one thing. */
export const nameOf = (r: Spent) => (r.source === 'EXPENSE' ? r.category : 'Equipment')

export function expenseSlices(rows: Spent[]): Slice[] {
  const sums = new Map<string, number>()
  for (const r of rows) sums.set(nameOf(r), (sums.get(nameOf(r)) ?? 0) + r.amount)
  const all = [...sums].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const slices = all.slice(0, 5).map(([label, value]) => ({ label, value, names: [label] }))
  const rest = all.slice(5)
  if (rest.length) slices.push({ label: OTHER, value: rest.reduce((t, [, v]) => t + v, 0), names: rest.map(([n]) => n) })
  return slices
}

export const inSlice = (r: Spent, s: Slice) => s.names.includes(nameOf(r))

/** The category the database gives a salary payment (owner_pay_salary). */
export const SALARY = 'Salary'

/** What one name, such as Salary or Equipment, came to, and its share of everything. Counted from the rows, so a name the
 *  pie has folded into "Everything else" still has its figure. */
export function spentOn(rows: Spent[], name: string) {
  const total = rows.reduce((t, r) => t + r.amount, 0)
  const value = rows.reduce((t, r) => t + (nameOf(r) === name ? r.amount : 0), 0)
  return { value, share: total > 0 ? Math.round((value / total) * 100) : 0 }
}

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const DAY_MS = 86_400_000

/** The period before, as long as the part of `range` that has happened: a month against the same days of the month before,
 *  anything else against the days just before it. Null when the range has not started. */
export function previousRange({ from, to }: { from: string; to: string }, today: string) {
  const end = to < today ? to : today
  if (end < from) return null
  const days = (day(end) - day(from)) / DAY_MS + 1
  const wholeMonth = from.endsWith('-01') && to.slice(0, 7) === from.slice(0, 7) && iso(day(to) + DAY_MS).endsWith('-01')
  if (!wholeMonth) return { from: iso(day(from) - days * DAY_MS), to: iso(day(from) - DAY_MS) }
  const last = iso(day(from) - DAY_MS)
  const first = `${last.slice(0, 7)}-01`
  // A month that is over is compared with the whole month before, however long either is.
  const upTo = end === to ? last : iso(Math.min(day(last), day(first) + (days - 1) * DAY_MS))
  return { from: first, to: upTo }
}
