/** What the owner has to act on, in the order the Overview shows it. */
const KINDS = [
  { key: 'registrations', one: 'registration to review', many: 'registrations to review' },
  { key: 'payments', one: 'payment to verify', many: 'payments to verify' },
  { key: 'plans', one: 'plan ends within 7 days', many: 'plans end within 7 days' },
  { key: 'complaints', one: 'open complaint', many: 'open complaints' },
] as const

export type AttentionKey = (typeof KINDS)[number]['key']

/** Keeps only what has something waiting. A count that is not known (still loading, or it failed) goes to `unknown`,
 *  so the page never says "all clear" about something it did not check. */
export function attention(counts: Record<AttentionKey, number | null | undefined>) {
  const items: { key: AttentionKey; count: number; label: string }[] = []
  const unknown: AttentionKey[] = []
  for (const k of KINDS) {
    const count = counts[k.key]
    if (count === null || count === undefined) unknown.push(k.key)
    else if (count > 0) items.push({ key: k.key, count, label: count === 1 ? k.one : k.many })
  }
  return { items, unknown }
}
