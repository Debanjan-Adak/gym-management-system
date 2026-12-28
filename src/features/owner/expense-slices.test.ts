import { expect, it } from 'vitest'
import { expenseSlices, inSlice, OTHER, previousRange, spentOn } from './expense-slices'

const row = (category: string, amount: number, source: 'EXPENSE' | 'EQUIPMENT_COST' | 'REPAIR' = 'EXPENSE') => ({ category, amount, source })

it('groups by category, equipment spending together, biggest first', () => {
  const s = expenseSlices([row('Rent', 500), row('Salary', 900), row('Rent', 100), row('Purchase', 200, 'EQUIPMENT_COST'), row('Repair', 50, 'REPAIR')])
  expect(s.map((x) => [x.label, x.value])).toEqual([['Salary', 900], ['Rent', 600], ['Equipment', 250]])
})
it('keeps at most five and adds the rest into Other, and Other finds its rows', () => {
  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((c, i) => row(c, 100 - i))
  const s = expenseSlices(rows)
  expect(s.map((x) => x.label)).toEqual(['A', 'B', 'C', 'D', 'E', OTHER])
  expect(s[5].value).toBe(95 + 94)
  expect(rows.filter((r) => inSlice(r, s[5])).map((r) => r.category)).toEqual(['F', 'G'])
})
it('totals one name with its share, also when the pie folds it away', () => {
  const rows = [row('Salary', 300), row('Rent', 600), row('Fix', 100, 'REPAIR')]
  expect(spentOn(rows, 'Salary')).toEqual({ value: 300, share: 30 })
  expect(spentOn(rows, 'Equipment')).toEqual({ value: 100, share: 10 })
  expect(spentOn([], 'Salary')).toEqual({ value: 0, share: 0 })
})
it('compares with the same stretch before', () => {
  const dec = { from: '2026-12-01', to: '2026-12-31' }
  expect(previousRange(dec, '2026-12-28')).toEqual({ from: '2026-11-01', to: '2026-11-28' })
  expect(previousRange(dec, '2027-01-05')).toEqual({ from: '2026-11-01', to: '2026-11-30' })
  expect(previousRange({ from: '2026-03-01', to: '2026-03-31' }, '2026-03-30')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
  expect(previousRange({ from: '2026-12-28', to: '2027-01-03' }, '2026-12-29')).toEqual({ from: '2026-12-26', to: '2026-12-27' })
  expect(previousRange({ from: '2026-12-10', to: '2026-12-19' }, '2026-12-28')).toEqual({ from: '2026-11-30', to: '2026-12-09' })
  expect(previousRange(dec, '2026-11-30')).toBeNull()
})
