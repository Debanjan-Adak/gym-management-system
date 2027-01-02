// Expenses that repeat every month: when the next one is added, and what a Save has to do.
// The nightly job does the adding (private.run_recurring_expenses); this only says the same date in advance.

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

type Details = { category: string; amount: number; date: string; note: string; method?: string }

/** What the coming months take from an expense. The date is not one of them: it changes this month only. */
export const detailsChanged = (a: Details, b: Details) =>
  a.category !== b.category || a.amount !== b.amount || a.note.trim() !== b.note.trim() || a.method !== b.method

export type Step = 'expense' | 'start' | 'stop' | 'coming'

/**
 * The calls a Save of an edited expense makes, in order.
 * `opened` is the expense as the window opened, `saved` what an earlier try already saved of it.
 * `repeats` is whether its series is on, undefined while that is not known: repeating is then left alone.
 */
export function saveSteps({ opened, saved, next, repeats, on, coming }: {
  opened: Details; saved?: Details; next: Details; repeats: boolean | undefined; on: boolean; coming: boolean
}): Step[] {
  const last = saved ?? opened
  const steps: Step[] = detailsChanged(last, next) || last.date !== next.date ? ['expense'] : []
  if (repeats === undefined) return steps
  if (on && !repeats) steps.push('start')
  if (!on && repeats) steps.push('stop')
  if (on && repeats && coming && detailsChanged(opened, next)) steps.push('coming')
  return steps
}

/** What to say when a step fails: what was saved and what was not. */
export function saveProblem(step: Step, expenseSaved: boolean) {
  if (step === 'expense') return 'Nothing was saved.'
  const not = { start: 'Repeating was not turned on.', stop: 'Repeating was not turned off.', coming: 'The coming months were not changed.' }[step]
  return `${expenseSaved ? 'The expense was saved. ' : ''}${not}`
}
