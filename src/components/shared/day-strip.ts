export const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** The seven days a DayStrip shows: the last seven, ending today, so yesterday is always there. An older day sits in the
 *  middle of its own seven. Never past today, never before `min`. */
export function stripDays(day: string, today: string, min?: string): string[] {
  let end = day >= shift(today, -6) ? today : shift(day, 3)
  if (min && shift(end, -6) < min) end = shift(min, 6) > today ? today : shift(min, 6)
  const all = Array.from({ length: 7 }, (_, i) => shift(end, i - 6))
  return min ? all.filter((d) => d >= min) : all
}

export const fmtDay = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' })

/** The chosen day in words. */
export const dayName = (d: string, today: string) =>
  d === today ? 'Today' : d === shift(today, -1) ? 'Yesterday'
    : fmtDay(d, { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }) }).replace(',', '')
