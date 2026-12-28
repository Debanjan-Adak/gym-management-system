import type { useDues, useRenewalsDue } from '@/features/staff/billing-api'
import { shortDate } from '@/lib/short'

export type Due = NonNullable<ReturnType<typeof useDues>['data']>[number]
export type Renewal = NonNullable<ReturnType<typeof useRenewalsDue>['data']>[number]
export type View = 'all' | 'LATE' | 'MEMBERSHIP' | 'PERSONAL_TRAINING' | 'RENEWALS'
export type SortKey = 'name' | 'date' | 'left'

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
/** Late in words: "7 days late", "Due today", "Due 29 Dec". */
export const lateText = (r: Pick<Due, 'days_overdue' | 'due_on'>) =>
  r.days_overdue > 0 ? `${days(r.days_overdue)} late` : r.days_overdue === 0 ? 'Due today' : `Due ${shortDate(r.due_on)}`
/** `days_left` counts the days after today, and the last day still counts as one. */
export const leftText = (n: number) => (n < 0 ? 'Ended' : n === 0 ? 'Ends today' : `${days(n + 1)} left`)

export const inView = (r: Pick<Due, 'days_overdue' | 'kinds'>, view: View) =>
  view === 'all' || (view === 'LATE' ? r.days_overdue > 0 : r.kinds.includes(view))

/** Every word typed must be somewhere in the row. */
export const matches = (q: string, words: (string | null | undefined)[]) => {
  const hay = words.join(' ').toLowerCase()
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))
}

export function sortRows<T extends { name: string; date: string; left: number }>(rows: readonly T[], key: SortKey, desc: boolean) {
  const by = (a: T, b: T) => (key === 'left' ? a.left - b.left : a[key].localeCompare(b[key]))
  return [...rows].sort((a, b) => (desc ? -by(a, b) : by(a, b)))
}
