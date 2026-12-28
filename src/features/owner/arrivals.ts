// When members arrive and leave, from member_arrivals: one row for each weekday (1 is Monday) and hour of the day.

export type HourRow = { weekday: number; hour: number; came: number; went: number }
export type Way = 'came' | 'went'
/** One bar: the hours it stands for, from `hour` up to `hour + step`. */
export type HourBar = { hour: number; label: string; value: number }

export const hourName = (h: number) => `${h % 24 % 12 || 12} ${h % 24 < 12 ? 'am' : 'pm'}`
export const hourSpan = (h: number, step = 1) => `${hourName(h)} to ${hourName(h + step)}`

/** A bar for each hour (or two) from the first with anyone to the last, quiet ones between them included. */
export function hourBars(rows: readonly HourRow[], way: Way, step = 1): HourBar[] {
  const sums = Array.from({ length: Math.ceil(24 / step) }, () => 0)
  for (const r of rows) sums[Math.floor(r.hour / step)] += r[way]
  const first = sums.findIndex((n) => n > 0)
  if (first < 0) return []
  const last = sums.findLastIndex((n) => n > 0)
  return sums.slice(first, last + 1).map((value, i) => ({ hour: (first + i) * step, label: hourName((first + i) * step), value }))
}

/** The place of the tallest bar; the earlier one when two are level. */
export const topBar = (bars: readonly { value: number }[]) => bars.reduce((best, b, i) => (best < 0 || b.value > bars[best].value ? i : best), -1)

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const dayBars = (rows: readonly HourRow[]) =>
  DAYS.map((label, i) => ({ label, value: rows.reduce((n, r) => (r.weekday === i + 1 ? n + r.came : n), 0) }))

export function middle(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null
}
