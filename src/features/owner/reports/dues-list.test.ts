import { expect, test } from 'vitest'
import { inView, lateText, leftText, matches, sortRows } from './dues-list'

test('late and left in words', () => {
  expect(lateText({ days_overdue: 1, due_on: '2026-12-27' })).toBe('1 day late')
  expect(lateText({ days_overdue: 0, due_on: '2026-12-28' })).toBe('Due today')
  expect([-1, 0, 1].map(leftText)).toEqual(['Ended', 'Ends today', '2 days left'])
})
test('a bill for a plan and training shows under both', () => {
  const r = { days_overdue: -2, kinds: ['MEMBERSHIP', 'PERSONAL_TRAINING'] }
  expect((['all', 'LATE', 'MEMBERSHIP', 'PERSONAL_TRAINING'] as const).map((v) => inView(r, v))).toEqual([true, false, true, true])
})
test('search needs every word', () => {
  expect(matches('asha 42', ['Asha Rao', null, 'INV-00042'])).toBe(true)
  expect(matches('asha 43', ['Asha Rao', null, 'INV-00042'])).toBe(false)
})
test('sorting by date and by amount', () => {
  const rows = [{ name: 'B', date: '2026-12-02', left: 900 }, { name: 'A', date: '2026-12-01', left: 1000 }]
  expect(sortRows(rows, 'date', false).map((r) => r.name)).toEqual(['A', 'B'])
  expect(sortRows(rows, 'left', true).map((r) => r.name)).toEqual(['A', 'B'])
})
