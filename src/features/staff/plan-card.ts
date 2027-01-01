import { formatINR } from '@/lib/format'
import { lineName, type BillLine } from './bill-lines'

/** The one membership the plan card shows: running first, then unpaid, coming, ended. The list below leaves it out. */
export function cardSub<S extends { status: string }>(subs: S[]): S | undefined {
  const of = (...status: string[]) => subs.find((s) => status.includes(s.status))
  return of('ACTIVE', 'FROZEN') ?? of('PENDING_PAYMENT') ?? of('SCHEDULED') ?? of('EXPIRED')
}

/** A membership that can still be frozen, resumed or cancelled. */
export const isLive = (sub: { status: string }) => sub.status !== 'EXPIRED' && sub.status !== 'CANCELLED'

/** What each other unpaid bill is for, oldest first: that is the one Collect takes. `bills` come newest first. */
export function owedNames(bills: { id: string; status: string; invoice_lines: BillLine[] }[], planBillId: string | undefined) {
  return bills.filter((b) => b.status === 'DUE' && b.id !== planBillId).reverse()
    .map((b) => [...b.invoice_lines].sort((x, y) => (x.position ?? 0) - (y.position ?? 0))[0])
    .map((l) => (l ? lineName(l) : 'another bill'))
}

export type MoneyLine =
  | { kind: 'owed'; amount: number; line: string }
  | { kind: 'paid' | 'price'; amount: number }

/** The plan card's one money statement: everything owed if anything is, else what was paid, else (no bill) the price. */
export function moneyLine({ due, others, paid, price }: {
  /** Left on the plan's own bill. */
  due: number
  /** Every other unpaid bill. */
  others: { count: number; amount: number; /** From owedNames: says what the money is for. */ names?: string[] }
  /** Paid on the plan's own bill; null without a bill. */
  paid: number | null
  price: number | null
}): MoneyLine | null {
  const owed = due + others.amount
  if (owed > 0) {
    const rest = `on ${others.count} other ${others.count === 1 ? 'bill' : 'bills'}`
    const first = others.names?.[0]
    const line = others.count === 0 ? 'Due on this plan' : due > 0 ? `${formatINR(due)} for this plan, ${formatINR(others.amount)} ${rest}`
      : first ? `${formatINR(others.amount)} due for ${first}${others.count > 1 ? ` and ${others.count - 1} more` : ''}` : `Due ${rest}`
    return { kind: 'owed', amount: owed, line }
  }
  if (paid != null) return { kind: 'paid', amount: paid }
  return price == null ? null : { kind: 'price', amount: price }
}
