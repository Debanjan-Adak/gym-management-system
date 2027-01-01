import { todayIST } from '../dates'

const istDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })

/** The day someone became a member (yyyy-mm-dd): the start of their earliest plan that has begun, else the day their
 *  account was made. Null while the plans are still being read, so the account date never flashes first. */
export function memberSince(subs: readonly { start_date: string }[] | undefined, createdAt: string | null | undefined, today = todayIST()): string | null {
  if (!subs) return null
  const first = subs.map((s) => s.start_date).filter((d) => d <= today).sort()[0]
  return first ?? (createdAt ? istDay.format(new Date(createdAt)) : null)
}

/** "Nov 2025". */
export const sinceText = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
