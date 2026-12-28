// Formatters are hoisted: Intl objects are expensive to create per render.
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const dateFmt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })

export const formatINR = (amount: number) => inr.format(amount)
/** An amount of money as written on screen: those are drawn green (.money), unless the money is owed. */
export const isMoney = (text: unknown) => typeof text === 'string' && text.includes('₹')
export const formatDate = (iso: string) => dateFmt.format(new Date(iso))
export const formatDays = (days: number) => (days === 1 ? '1 day' : `${days} days`)

const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
const dateTimeFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })

export const formatTime = (iso: string) => timeFmt.format(new Date(iso))
export const formatDateTime = (iso: string) => dateTimeFmt.format(new Date(iso))

/** e.g. 1 hr 05 min, 12 min, 40 sec */
export function formatDuration(fromIso: string, toIso: string) {
  const s = Math.max(0, Math.round((new Date(toIso).getTime() - new Date(fromIso).getTime()) / 1000))
  if (s < 60) return `${s} sec`
  return compactMinutes(s / 60)
}

/** Short durations: "45 min", "1 hr 15 min", "4 hr" (no "00 min"), and whole hours from 10 hr up ("24 hr"). */
export function compactMinutes(total: number) {
  const m = Math.max(0, Math.round(total))
  if (m < 60) return `${m} min`
  if (m >= 600) return `${Math.round(m / 60)} hr`
  const h = Math.floor(m / 60)
  const r = m % 60
  return r === 0 ? `${h} hr` : `${h} hr ${r} min`
}

const ago = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
/** e.g. "2 hours ago", "yesterday" */
export function formatAgo(iso: string) {
  const mins = Math.round((new Date(iso).getTime() - Date.now()) / 60000)
  const abs = Math.abs(mins)
  if (abs < 1) return 'just now'
  if (abs < 60) return ago.format(mins, 'minute')
  if (abs < 60 * 24) return ago.format(Math.round(mins / 60), 'hour')
  if (abs < 60 * 24 * 30) return ago.format(Math.round(mins / 1440), 'day')
  return formatDate(iso)
}
