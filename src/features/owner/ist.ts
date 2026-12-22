import { compactMinutes } from '@/lib/format'
// Date helpers in Indian time (Asia/Kolkata, UTC+5:30, no daylight saving). Dates are 'YYYY-MM-DD' strings.

const IST_MS = 19_800_000

/** Indian date, minutes since midnight, and weekday (Monday = 0) of an instant. */
export function istParts(iso: string) {
  const d = new Date(new Date(iso).getTime() + IST_MS)
  return { date: d.toISOString().slice(0, 10), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), dow: (d.getUTCDay() + 6) % 7 }
}

export const todayIst = () => istParts(new Date().toISOString()).date

/** Days from today to a plan's last day: 0 means it ends today. What a screen calls "days left" counts the last day too (daysLeftText). */
export const planDaysLeft = (end: string) => Math.round((Date.parse(`${end.slice(0, 10)}T00:00:00Z`) - Date.parse(`${todayIst()}T00:00:00Z`)) / 86_400_000)

/** "6 days left", today and the last day both counted, the way the member's own screen counts. Takes planDaysLeft's number. */
export const daysLeftText = (days: number) => (days <= 0 ? 'Ends today' : `${days + 1} days left`)

export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** The Monday on or before a date. */
export function mondayOf(date: string) {
  const dow = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
  return addDays(date, -dow)
}

/** The instant a given Indian date starts. */
export const istStart = (date: string) => `${date}T00:00:00+05:30`

export const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** 400 -> "6 hr 40 min", 45 -> "45 min", 0 -> "0 min". */
export function formatMinutes(total: number) {
  return compactMinutes(total)
}

export const clock12 = (minutes: number) => {
  const h = Math.floor(minutes / 60) % 24
  return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
