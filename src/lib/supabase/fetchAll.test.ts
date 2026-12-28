import { describe, expect, it } from 'vitest'
import { fetchAll } from './fetchAll'

const table = (size: number) => {
  const rows = Array.from({ length: size }, (_, i) => i)
  return (from: number, to: number) => Promise.resolve({ data: rows.slice(from, to + 1), error: null })
}

describe('fetchAll', () => {
  it('reads past the 1000 row limit with nothing missed or twice', async () => {
    for (const size of [0, 999, 1000, 1001, 2500]) {
      const rows = await fetchAll(table(size))
      expect([rows.length, new Set(rows).size]).toEqual([size, size])
    }
  })
  it('fails whole when a later page fails, so a total is never cut short', async () => {
    const good = table(2500)
    await expect(fetchAll((a, b) => (a ? Promise.resolve({ data: null, error: new Error('lost') }) : good(a, b)))).rejects.toThrow('lost')
  })
})
