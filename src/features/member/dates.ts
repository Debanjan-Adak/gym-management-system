// Business day is Asia/Kolkata. Dates are handled as 'YYYY-MM-DD' strings.
const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })

export const todayIST = () => ymd.format(new Date())

const MS_DAY = 86_400_000
const toUTC = (d: string) => Date.parse(`${d}T00:00:00Z`)

/** Whole days from a to b (b - a). */
export const daysBetween = (a: string, b: string) => Math.round((toUTC(b) - toUTC(a)) / MS_DAY)
