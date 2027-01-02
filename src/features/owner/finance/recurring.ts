// Expenses that repeat every week or month: when the next one is added, and what a Save has to do.
// The nightly job does the adding (private.run_recurring_expenses); this only says the same date in advance
// (private.next_repeat_date).
import { shortDate } from '@/lib/short'

export type Every = 'WEEK' | 'MONTH'

/** The first monthly date after both `start` and `today`, counted from `start`. A month without that day gives its last one. */
export function nextMonthly(start: string, today: string): string {
  const after = today > start ? today : start
  const [y, m, d] = start.split('-').map(Number)
  for (let k = 1; ; k++) {
    // Day 0 of the month after is the last day of this one.
    const last = new Date(Date.UTC(y, m + k, 0)).getUTCDate()
    const next = new Date(Date.UTC(y, m - 1 + k, Math.min(d, last))).toISOString().slice(0, 10)
    if (next > after) return next
  }
}

const WEEK = 7 * 86_400_000

/** The first date after both `start` and `today` that is a whole number of weeks from `start`. */
export function nextWeekly(start: string, today: string): string {
  const from = Date.parse(start)
  const after = Math.max(from, Date.parse(today))
  return new Date(from + (Math.floor((after - from) / WEEK) + 1) * WEEK).toISOString().slice(0, 10)
}

export const nextRepeat = (start: string, today: string, every: Every) => (every === 'WEEK' ? nextWeekly : nextMonthly)(start, today)

const weekday = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' })
/** "2 Feb", or with its weekday for a weekly one: "Sat, 9 Jan". */
export const nextDay = (date: string, every: Every) => (every === 'WEEK' ? `${weekday.format(new Date(date))}, ${shortDate(date)}` : shortDate(date))

type Details = { category: string; amount: number; date: string; note: string; method?: string }

/** What the coming ones take from an expense. The date is not one of them: it changes this one only. */
export const detailsChanged = (a: Details, b: Details) =>
  a.category !== b.category || a.amount !== b.amount || a.note.trim() !== b.note.trim() || a.method !== b.method

export type Step = 'expense' | 'start' | 'stop' | 'every' | 'coming'

/**
 * The calls a Save of an edited expense makes, in order.
 * `opened` is the expense as the window opened, `saved` what an earlier try already saved of it.
 * `repeats` is how often its series repeats, null when it does not, undefined while that is not known: repeating is
 * then left alone. `every` is what the form has picked.
 * A changed frequency also gives the coming ones this expense's details (repeat_expense always copies them), so it
 * takes the place of 'coming' and the form asks no question.
 */
export function saveSteps({ opened, saved, next, repeats, on, every, coming }: {
  opened: Details; saved?: Details; next: Details; repeats: Every | null | undefined; on: boolean; every: Every; coming: boolean
}): Step[] {
  const last = saved ?? opened
  const steps: Step[] = detailsChanged(last, next) || last.date !== next.date ? ['expense'] : []
  if (repeats === undefined) return steps
  if (on && !repeats) steps.push('start')
  if (!on && repeats) steps.push('stop')
  if (on && repeats && every !== repeats) steps.push('every')
  else if (on && repeats && coming && detailsChanged(opened, next)) steps.push('coming')
  return steps
}

/** What to say when a step fails: what was saved and what was not. */
export function saveProblem(step: Step, expenseSaved: boolean) {
  if (step === 'expense') return 'Nothing was saved.'
  const not = { start: 'Repeating was not turned on.', stop: 'Repeating was not turned off.', every: 'Repeating was not changed.', coming: 'The coming ones were not changed.' }[step]
  return `${expenseSaved ? 'The expense was saved. ' : ''}${not}`
}
