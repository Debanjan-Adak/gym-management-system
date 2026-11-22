// Business day is Asia/Kolkata. Dates are handled as 'YYYY-MM-DD' strings.
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })

export const todayIST = () => ymd.format(new Date())

const MS_DAY = 86_400_000
const toUTC = (d: string) => Date.parse(`${d}T00:00:00Z`)

/** Whole days from a to b (b - a). */
export const daysBetween = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / MS_DAY)

// Short forms for list rows ("8:15 pm", "22 Nov", "3 days ago"). Full stamps belong in exports and detail pages.
const IST = 'Asia/Kolkata'
const timeShort = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: IST })
const dayShort = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: IST })
const dayYear = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: IST })

export const shortTime = (iso: string) => timeShort.format(new Date(iso))
/** "22 Nov", with the year only when it is not this year. */
export const shortDate = (iso: string) => (dayYear.format(new Date(iso)).endsWith(todayIST().slice(0, 4)) ? dayShort : dayYear).format(new Date(iso))
/** "8:15 – 9:20 pm": am/pm once when both ends share it; "8:15 pm – now" when still inside. */
export function timeRange(from: string, to: string | null) {
  const a = shortTime(from)
  if (!to) return `${a} – now`
  const b = shortTime(to)
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)} – ${b}` : `${a} – ${b}`
}
/** today / yesterday / tomorrow / 3 days ago / in 3 days, by IST calendar day; older than a month falls back to the date. */
export function relDay(iso: string) {
  const d = daysBetween(todayIST(), ymd.format(new Date(iso)))
  if (d === 0) return 'today'
  if (d === -1) return 'yesterday'
  if (d === 1) return 'tomorrow'
  if (d < 0) return d > -31 ? `${-d} days ago` : shortDate(iso)
  return `in ${d} days`
}

/** "now", "5 min", "3 hr", then yesterday / "3 days ago" / "12 Oct". */
export function agoShort(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins} min`
  if (mins < 60 * 24 && relDay(iso) === 'today') return `${Math.floor(mins / 60)} hr`
  return relDay(iso)
}
