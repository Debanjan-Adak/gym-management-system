import { formatINR } from '@/lib/format'

/** The one membership the plan card shows: running first, then unpaid, coming, ended. The list below leaves it out. */
export function cardSub<S extends { status: string }>(subs: S[]): S | undefined {
  const of = (...status: string[]) => subs.find((s) => status.includes(s.status))
  return of('ACTIVE', 'FROZEN') ?? of('PENDING_PAYMENT') ?? of('SCHEDULED') ?? of('EXPIRED')
}

/** A membership that can still be frozen, resumed or cancelled. */
export const isLive = (sub: { status: string }) => sub.status !== 'EXPIRED' && sub.status !== 'CANCELLED'

export type MoneyLine =
  | { kind: 'owed'; amount: number; line: string }
  | { kind: 'paid' | 'price'; amount: number }

/** The plan card's one money statement: everything owed if anything is, else what was paid, else (no bill) the price. */
export function moneyLine({ due, others, paid, price }: {
  /** Left on the plan's own bill. */
  due: number
  /** Every other unpaid bill. */
  others: { count: number; amount: number }
  /** Paid on the plan's own bill; null without a bill. */
  paid: number | null
  price: number | null
}): MoneyLine | null {
  const owed = due + others.amount
  if (owed > 0) {
    const rest = `on ${others.count} other ${others.count === 1 ? 'bill' : 'bills'}`
    const line = others.count === 0 ? 'Due on this plan' : due > 0 ? `${formatINR(due)} for this plan, ${formatINR(others.amount)} ${rest}` : `Due ${rest}`
    return { kind: 'owed', amount: owed, line }
  }
  if (paid != null) return { kind: 'paid', amount: paid }
  return price == null ? null : { kind: 'price', amount: price }
}
