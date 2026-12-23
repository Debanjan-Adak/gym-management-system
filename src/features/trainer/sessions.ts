import { addDays } from '@/features/owner/ist'

/** The India calendar day of a moment, 'YYYY-MM-DD'. */
export const istDay = (at: string | number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(at))

type Session = { starts_at: string; ends_at: string; status: string }

/** Booked sessions that have not ended, grouped by day (soonest first); everything else is past or cancelled, newest first. */
export function splitSessions<T extends Session>(rows: T[], now: number) {
  const upcoming: { day: string; rows: T[] }[] = []
  const past: T[] = []
  for (const r of [...rows].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))) {
    if (r.status !== 'SCHEDULED' || Date.parse(r.ends_at) <= now) { past.unshift(r); continue }
    const day = istDay(r.starts_at)
    const last = upcoming.at(-1)
    if (last?.day === day) last.rows.push(r)
    else upcoming.push({ day, rows: [r] })
  }
  return { upcoming, past }
}

export function dayHeading(day: string, today: string) {
  if (day === today) return 'Today'
  if (day === addDays(today, 1)) return 'Tomorrow'
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export const lengthText = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ''}` : `${min}m`)

/** "in 3h 45m" for a session later today, "Now" while it runs, null for other days. */
export function countdown(s: { starts_at: string; ends_at: string }, now: number) {
  if (istDay(s.starts_at) !== istDay(now)) return null
  const start = Date.parse(s.starts_at)
  if (now >= start) return now < Date.parse(s.ends_at) ? 'Now' : null
  return `in ${lengthText(Math.ceil((start - now) / 60_000))}`
}

/** The other booked session this time would run into, if any. */
export function clashWith<T extends Session & { id: string }>(rows: T[], id: string, startsAt: string, endsAt: string) {
  return rows.find((r) => r.id !== id && r.status === 'SCHEDULED' && Date.parse(r.starts_at) < Date.parse(endsAt) && Date.parse(r.ends_at) > Date.parse(startsAt))
}

/** The one line under a disabled Book button: what is still missing, or null when nothing is. */
export function stillNeeded(client: boolean, time: boolean, days: number) {
  const missing = [!client && 'a client', !time && 'a start time', days === 0 && 'a day'].filter(Boolean) as string[]
  if (missing.length === 0) return null
  const last = missing.pop()!
  return `Still needed: ${missing.length ? `${missing.join(', ')} and ${last}` : last}.`
}
