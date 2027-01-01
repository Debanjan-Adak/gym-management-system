import { addDays } from './ist'

const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const named = (d: string) => dayFmt.format(new Date(`${d}T00:00:00Z`))

/** What is sent about a closed day. Days next to it with the same reason are one holiday, so all of them are named. */
export function closureText(day: string, closed: ReadonlyMap<string, string | null>, gym: string) {
  const why = closed.get(day) || ''
  const same = (d: string) => closed.has(d) && (closed.get(d) || '') === why
  let from = day
  let to = day
  while (same(addDays(from, -1))) from = addDays(from, -1)
  while (same(addDays(to, 1))) to = addDays(to, 1)
  return `${gym} is closed ${from === to ? `on ${named(from)}` : `from ${named(from)} to ${named(to)}`}${why ? ` (${why})` : ''}.`
}
