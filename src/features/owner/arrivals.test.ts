import { expect, test } from 'vitest'
import { dayBars, hourBars, hourName, hourSpan, middle, topBar } from './arrivals'

const rows = [
  { weekday: 1, hour: 6, came: 3, went: 0 },
  { weekday: 2, hour: 6, came: 2, went: 1 },
  { weekday: 1, hour: 9, came: 1, went: 4 },
]

test('one bar an hour, from the first arrival to the last, days added together', () => {
  expect(hourBars(rows, 'came').map((b) => [b.label, b.value])).toEqual([['6 am', 5], ['7 am', 0], ['8 am', 0], ['9 am', 1]])
  expect(hourBars(rows, 'went').map((b) => b.value)).toEqual([1, 0, 0, 4])
})
test('two hours a bar for a phone', () => {
  expect(hourBars(rows, 'came', 2)).toEqual([{ hour: 6, label: '6 am', value: 5 }, { hour: 8, label: '8 am', value: 1 }])
})
test('nobody came', () => {
  expect(hourBars([], 'came')).toEqual([])
  expect(topBar([])).toBe(-1)
  expect(middle([])).toBeNull()
})
test('names of hours, midnight and noon included', () => {
  expect([0, 11, 12, 23].map(hourName)).toEqual(['12 am', '11 am', '12 pm', '11 pm'])
  expect(hourSpan(23)).toBe('11 pm to 12 am')
})
test('the busiest bar, weekdays and the middle value', () => {
  expect(topBar([{ value: 2 }, { value: 5 }, { value: 5 }])).toBe(1)
  expect(dayBars(rows).map((d) => d.value)).toEqual([4, 2, 0, 0, 0, 0, 0])
  expect(middle([90, 30, 60])).toBe(60)
})
