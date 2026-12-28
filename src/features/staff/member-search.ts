export type Searchable = { name: string | null | undefined; phone?: string | null; ids?: number[] }

/** How well a person fits what was typed: lower is better, null is no match. Up to five digits are an ID and nothing
 *  else, longer digits a phone number, anything else words of the name. */
export function searchRank(query: string, m: Searchable): number | null {
  const q = query.trim().toLowerCase()
  if (!q) return 0
  const digits = q.replace(/[\s+()-]/g, '')
  if (/^\d+$/.test(digits)) {
    if (digits.length > 5) return (m.phone ?? '').replace(/\D/g, '').includes(digits) ? 0 : null
    if (m.ids?.some((id) => String(id) === digits)) return 0
    return m.ids?.some((id) => String(id).startsWith(digits)) ? 1 : null
  }
  const name = (m.name ?? '').toLowerCase()
  return q.split(/\s+/).every((w) => name.includes(w)) ? 0 : null
}

/** The rows that match, an exact ID first; otherwise in the order given. */
export function searchMembers<T>(query: string, rows: readonly T[], of: (row: T) => Searchable): T[] {
  return rows
    .map((row) => ({ row, rank: searchRank(query, of(row)) }))
    .filter((x) => x.rank !== null)
    .sort((a, b) => a.rank! - b.rank!)
    .map((x) => x.row)
}
