import type { Tone } from '@/components/shared/styles'
import type { StaffDay, StaffScan } from '../staff-api'

export const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}` : `${min}m`)

export type Judged = {
  label: string
  tone: Tone
  in: string | null
  /** Null while still inside, or when there is no exit scan. */
  out: string | null
  /** Null when the hours cannot be trusted (no exit, or closed by the system). */
  worked: number | null
  overtime: number | null
  late: boolean
  early: boolean
  present: boolean
  absent: boolean
}

/**
 * How one person's day reads. `day` is their owner_staff_days row; it is missing for anyone without pay rules, who can
 * only be described by their scans and is never judged late or absent. An auto-closed exit is made up by the system
 * (check-in + 12 hours), so it gives no hours, no early exit and no overtime.
 */
export function judgeDay(day: StaffDay | undefined, scans: StaffScan[], isToday: boolean): Judged {
  const auto = day?.override_kind !== 'TIMES' && scans.some((s) => s.status === 'MANUALLY_CLOSED')
  const open = day ? day.state === 'INSIDE' || day.state === 'NO_EXIT' : scans.some((s) => !s.check_out)
  const first = day ? day.first_in : (scans.map((s) => s.check_in).sort()[0] ?? null)
  const last = day ? day.last_out : (scans.flatMap((s) => (s.check_out ? [s.check_out] : [])).sort().at(-1) ?? null)
  const inside = open && (day ? day.state === 'INSIDE' : isToday)
  const noExit = open && !inside
  const minutes = day
    ? day.worked_minutes
    : Math.round(scans.reduce((t, s) => t + (s.check_out ? Date.parse(s.check_out) - Date.parse(s.check_in) : 0), 0) / 60_000)
  const worked = !first || noExit || auto || !minutes ? null : minutes
  const overtime = day?.scheduled && day.state === 'DONE' && day.required_minutes && worked && worked > day.required_minutes
    ? worked - day.required_minutes : null
  const late = !!day?.is_late
  const early = !!day?.is_early && !auto

  const [label, tone]: [string, Tone] =
    day?.state === 'ABSENT' ? ['Absent', 'bad']
    : day?.state === 'EXCUSED' ? ['Excused', 'neutral']
    : day?.state === 'UPCOMING' ? ['Not in yet', 'neutral']
    : day?.state === 'OFF' ? ['Day off', 'neutral']
    : !day && !first ? ['No pay rules', 'neutral']
    : inside ? ['Inside', 'good']
    : late ? ['Late', 'warn']
    : noExit ? ['No exit scan', 'warn']
    : auto ? ['Auto-closed', 'warn']
    : early ? ['Left early', 'warn']
    : day?.is_short ? ['Short hours', 'warn']
    : day ? ['On time', 'good']
    : ['Present', 'good']

  return { label, tone, in: first, out: open ? null : last, worked, overtime, late, early, present: !!first, absent: day?.state === 'ABSENT' }
}
