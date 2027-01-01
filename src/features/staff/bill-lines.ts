import { formatINR } from '@/lib/format'

// How a bill and its lines are put into words. Used by the bill on screen, its PDF, the message and the lists.

export type BillLine = {
  line_kind: string; description: string; quantity: number; period_start: string | null; period_end: string | null
  position?: number; service_plan_id?: string | null; trainer_client_id?: string | null
}
type Money = { status: string; total: number | string; amount_paid: number | string }

export const countWords = (n: number, unit: 'day' | 'month') => `${n} ${unit}${n === 1 ? '' : 's'}`

/** How long a membership or PT line runs; '' for anything else. The one place to add calendar months and class counts. */
export function lineLength(l: Omit<BillLine, 'description'>) {
  if (l.line_kind !== 'MEMBERSHIP' && l.line_kind !== 'PERSONAL_TRAINING') return ''
  // A trainer's monthly fee: the database counts its quantity in months.
  if (l.trainer_client_id && !l.service_plan_id) return countWords(Number(l.quantity), 'month')
  if (!l.period_start || !l.period_end) return ''
  return countWords(Math.round((Date.parse(l.period_end) - Date.parse(l.period_start)) / 86_400_000) + 1, 'day')
}

/** What a line says instead of a quantity column: its length, else the quantity when there is more than one. */
export const lineNote = (l: Omit<BillLine, 'description'>) => lineLength(l) || (Number(l.quantity) > 1 ? `Qty ${Number(l.quantity)}` : '')

/** The line's name. The database writes "(30 days)" into a plan's name; that goes where the length is said beside it. */
export const lineName = (l: BillLine) => (lineLength(l) ? l.description.replace(/ \(\d+ days\)$/, '') : l.description)

/** A bill in a list: the first thing on it, and how many more. */
export function billTitle(lines: BillLine[]) {
  const first = [...lines].sort((a, b) => (a.position ?? 0) - (b.position ?? 0))[0]
  if (!first) return 'Bill'
  return lines.length > 1 ? `${lineName(first)} and ${lines.length - 1} more` : lineName(first)
}

/** Some money is in and some is still owed. */
export const isPartPaid = (b: Money) => b.status === 'DUE' && Number(b.amount_paid) > 0 && Number(b.amount_paid) < Number(b.total)

export const billState = (b: Money) => (b.status === 'VOID' ? 'Void' : b.status === 'PAID' ? 'Paid' : isPartPaid(b) ? 'Part paid' : 'Due')

export const partPaidWords = (b: Money) => `Part paid: ${formatINR(Number(b.amount_paid))} of ${formatINR(Number(b.total))}`
export const leftWords = (b: Money) => `${formatINR(Number(b.total) - Number(b.amount_paid))} left`
