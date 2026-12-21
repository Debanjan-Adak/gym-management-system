const PAGE = 1000

/**
 * PostgREST returns at most 1000 rows per request, silently. This pages a query with `.range()` until a short page.
 * `build` must return the same query with a stable, unique-enough `.order()` so pages do not overlap or skip.
 */
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1)
    if (error) throw error
    const page = data ?? []
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}
