import { expect, test } from 'vitest'
import { isLong, labelAt } from './scroll-marks'

const rows = [
  { label: 'Dec 2026', top: 0, bottom: 72 },
  { label: 'Nov 2026', top: 80, bottom: 152 },
]

test('the label is that of the row at the height, and holds through the gap under it', () => {
  expect(labelAt(rows, 40)).toBe('Dec 2026')
  expect(labelAt(rows, 76)).toBe('Dec 2026')
  expect(labelAt(rows, 100)).toBe('Nov 2026')
})

test('no label above the list, or well below it', () => {
  expect(labelAt(rows, -10)).toBeNull()
  expect(labelAt(rows, 400)).toBeNull()
})

test('two columns side by side give a label only when they agree', () => {
  expect(labelAt([rows[0], { label: 'Legs', top: 0, bottom: 72 }], 40)).toBeNull()
  expect(labelAt([rows[0], rows[0]], 40)).toBe('Dec 2026')
})

test('only a list well past one screen is long', () => {
  expect(isLong(rows, 640)).toBe(false)
  expect(isLong([rows[0], { label: 'Oct 2026', top: 900, bottom: 1000 }], 640)).toBe(true)
  expect(isLong([], 640)).toBe(false)
})
