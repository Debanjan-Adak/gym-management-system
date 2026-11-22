// Short date/time strings for one-line list meta (IST).
const IST = 'Asia/Kolkata'
const dm = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: IST })
const tm = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: IST })

/** "22 Nov" from an ISO timestamp or a yyyy-mm-dd day. */
export const shortDate = (v: string) => dm.format(new Date(v.length === 10 ? `${v}T12:00:00+05:30` : v))
/** "8:15 pm" */
export const shortTime = (iso: string) => tm.format(new Date(iso)).replace(/\b(am|pm)\b/i, (s) => s.toLowerCase())
/** "today", "yesterday", "3 days ago", "2 wk ago" (IST calendar days). */
export const shortAgo = (iso: string) => {
  const day = (d: Date) => Math.floor((d.getTime() + 5.5 * 3600_000) / 86_400_000)
  const n = day(new Date()) - day(new Date(iso))
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? `${n} days ago` : n < 60 ? `${Math.round(n / 7)} wk ago` : shortDate(iso)
}
