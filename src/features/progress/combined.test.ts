import { describe, expect, it } from 'vitest'
import { allDates, percentSince, spread, valueAt } from './combined'

const p = (date: string, value: number) => ({ date, value })

describe('percentSince', () => {
  it('is the change from the first reading, in percent', () => {
    expect(percentSince([p('2026-10-01', 80), p('2026-11-01', 76), p('2026-12-01', 82)]).map((x) => x.pct)).toEqual([0, -5, 2.5])
  })
  it('draws nothing from a single reading', () => {
    expect(percentSince([p('2026-10-01', 80)])).toEqual([])
  })
})

describe('valueAt', () => {
  const rows = [p('2026-10-01', 80), p('2026-11-01', 78), p('2026-11-01', 77)]
  it('takes the last reading on or before the date', () => {
    expect(valueAt(rows, '2026-10-15')).toEqual(p('2026-10-01', 80))
    expect(valueAt(rows, '2026-11-01')).toEqual(p('2026-11-01', 77))
  })
  it('is nothing before the first reading', () => {
    expect(valueAt(rows, '2026-09-30')).toBeUndefined()
  })
})

describe('allDates', () => {
  it('lists every date once, oldest first', () => {
    expect(allDates([[p('2026-11-01', 1)], [p('2026-10-01', 1), p('2026-11-01', 2)]])).toEqual(['2026-10-01', '2026-11-01'])
  })
})

describe('spread', () => {
  it('keeps labels a gap apart, in their order and inside the box', () => {
    expect(spread([50, 52, 10], 20, 0, 100)).toEqual([50, 70, 10])
    expect(spread([98, 99, 100], 20, 0, 100)).toEqual([60, 80, 100])
  })
})
