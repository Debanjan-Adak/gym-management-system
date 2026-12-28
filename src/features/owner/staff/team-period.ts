import type { StaffDay, StaffScan } from '../staff-api'
import { scansByDay } from '../staff-api'
import { judgeDay } from './day'

export type PeriodRow = { came: number; /** Shift days so far; null without pay rules, when nobody can be absent. */ shifts: number | null; late: number; absent: number; minutes: number }

/** One person's days added up, each day judged the way the one-day list judges it. */
export function sumPeriod(days: StaffDay[], scans: StaffScan[], today: string): PeriodRow {
  const scansOn = new Map(scansByDay(scans).map((g) => [g.date, g.scans]))
  const dayOn = new Map(days.map((d) => [d.work_date, d]))
  const out: PeriodRow = { came: 0, shifts: days.length ? 0 : null, late: 0, absent: 0, minutes: 0 }
  for (const date of new Set([...scansOn.keys(), ...dayOn.keys()])) {
    const day = dayOn.get(date)
    const j = judgeDay(day, scansOn.get(date) ?? [], date === today)
    if (j.present) out.came++
    if (j.late) out.late++
    if (j.absent) out.absent++
    out.minutes += j.worked ?? 0
    if (out.shifts !== null && day?.scheduled && day.state !== 'UPCOMING' && day.state !== 'EXCUSED') out.shifts++
  }
  return out
}
