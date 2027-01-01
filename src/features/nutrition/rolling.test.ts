import { describe, expect, it } from 'vitest'
import { rollingAverage } from './rolling'

describe('rollingAverage', () => {
  it('skips days with nothing logged and says how many it covers', () => {
    const daily = new Map([['2026-11-01', 2000], ['2026-11-03', 1000]])
    expect(rollingAverage(daily, '2026-11-01', '2026-11-03')).toEqual([
      { date: '2026-11-01', value: 2000, days: 1 },
      { date: '2026-11-02', value: 2000, days: 1 },
      { date: '2026-11-03', value: 1500, days: 2 },
    ])
  })
  it('looks back seven days only, including days before the first one shown', () => {
    const daily = new Map([['2026-10-26', 700], ['2026-11-01', 100]])
    expect(rollingAverage(daily, '2026-11-01', '2026-11-02')).toEqual([
      { date: '2026-11-01', value: 400, days: 2 },
      { date: '2026-11-02', value: 100, days: 1 },
    ])
  })
  it('leaves out a day with nothing in its seven days', () => {
    expect(rollingAverage(new Map(), '2026-11-01', '2026-11-03')).toEqual([])
  })
})
