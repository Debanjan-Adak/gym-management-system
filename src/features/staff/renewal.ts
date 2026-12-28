import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { actionError } from './staff-api'

// The database refuses these renewals too (billing); this is so nobody fills in a bill only to be turned away.

type Sub = { status: string; start_date: string }
type Bill = { id: string; status: string; total: number; amount_paid: number }

const owed = (b: Bill) => Number(b.total) - Number(b.amount_paid)

export type Block =
  | { why: 'bill'; billId: string; /** Left on that bill. */ amount: number; count: number; total: number }
  | { why: 'waiting'; startsOn: string }

/** What stands in the way of another plan, or null. A first plan is always allowed. `bills` come newest first. */
export function renewalBlock(subs: Sub[], bills: Bill[]): Block | null {
  if (!subs.some((s) => s.status !== 'CANCELLED')) return null
  const due = bills.filter((b) => b.status === 'DUE')
  const oldest = due[due.length - 1]
  if (oldest) return { why: 'bill', billId: oldest.id, amount: owed(oldest), count: due.length, total: due.reduce((n, b) => n + owed(b), 0) }
  const next = subs.filter((s) => s.status === 'SCHEDULED').map((s) => s.start_date).sort()[0]
  return next ? { why: 'waiting', startsOn: next } : null
}

export const blockWords = (b: Block) =>
  b.why === 'waiting' ? `The next plan already starts on ${shortDate(b.startsOn)}.`
  : `${formatINR(b.total)} is unpaid${b.count > 1 ? ` on ${b.count} bills` : ''}. Collect it before renewing.`

const REFUSED: Record<string, string> = {
  RENEWAL_WAITING: 'The next plan is already waiting to start.',
  BILL_UNPAID: 'A bill is unpaid. Collect it before renewing.',
}

/** actionError, with the billing function's two refusal codes put into words. */
export const billError = (e: unknown, fallback: string) => REFUSED[(e as { message?: string } | null)?.message ?? ''] ?? actionError(e, fallback)

/** The plan's own bill and what is left on it, apart from every other unpaid bill; and which bill to collect on. */
export function planMoney<B extends Bill & { invoice_lines: { subscription_id: string | null }[] }>(bills: B[], subId: string | undefined) {
  const live = bills.filter((b) => b.status !== 'VOID')
  const bill = subId ? live.find((b) => b.invoice_lines.some((l) => l.subscription_id === subId)) : undefined
  const unpaid = live.filter((b) => b.status === 'DUE')
  const rest = unpaid.filter((b) => b.id !== bill?.id)
  const due = bill && bill.status === 'DUE' ? owed(bill) : 0
  return {
    bill, due,
    others: { count: rest.length, amount: rest.reduce((n, b) => n + owed(b), 0) },
    toPay: bill && bill.status === 'DUE' ? bill : unpaid[unpaid.length - 1],
  }
}
