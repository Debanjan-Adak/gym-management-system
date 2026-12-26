import { addDays } from '@/features/owner/ist'

// Figures for the Attendance page. Days are IST 'YYYY-MM-DD' strings, months 'YYYY-MM'.

const istDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
export const visitDate = (iso: string) => istDay.format(new Date(iso))

export const shiftMonth = (month: string, by: number) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1)).toISOString().slice(0, 7)

/** Monday to Sunday of the week holding `day`. */
export function weekOf(day: string) {
  const monday = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** The yoga class days the circles show: the last three weekends up to the one of this week, oldest first. */
export function classDaysShown(today: string) {
  const weekend = weekOf(today).slice(5)
  return [-14, -7, 0].flatMap((by) => weekend.map((d) => addDays(d, by)))
}

/** One month's visits, time and average, and the change in visits against the month before. The running month is compared
 *  with the same days of the month before, so early in a month is not read as a collapse. */
export function monthStats<T extends { check_in: string; check_out: string | null }>(visits: T[], month: string, today: string) {
  const inMonth = (m: string, lastDay: string) => visits.filter((v) => {
    const d = visitDate(v.check_in)
    return d.startsWith(m) && d.slice(8) <= lastDay
  })
  const running = month === today.slice(0, 7)
  const rows = inMonth(month, '31')
  const before = inMonth(shiftMonth(month, -1), running ? today.slice(8) : '31').length
  const done = rows.filter((v) => v.check_out)
  const totalMs = done.reduce((sum, v) => sum + (Date.parse(v.check_out!) - Date.parse(v.check_in)), 0)
  return {
    rows,
    totalMs,
    averageMs: done.length ? totalMs / done.length : 0,
    /** Percent; null when the month before has nothing to compare with. */
    change: before ? Math.round(((rows.length - before) / before) * 100) : null,
    difference: before ? rows.length - before : null,
  }
}
