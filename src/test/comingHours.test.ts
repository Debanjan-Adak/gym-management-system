import { describe, expect, it } from 'vitest'
import { comingHours, stillComing } from '@/features/member/coming-hours'

// 17:40 in India.
const now = Date.parse('2026-12-26T12:10:00Z')
const at = (h: number, n: number) => ({ hour_start: `2026-12-26T${String(h).padStart(2, '0')}:00:00+05:30`, planned_count: n })

describe('comingHours', () => {
  it('runs from this hour in India to the last planned one, gaps included, in any order', () => {
    const c = comingHours([at(20, 9), at(9, 4), at(18, 10)], now)
    expect(c.hours).toEqual([{ label: 'Now', value: 0 }, { label: '6 pm', value: 10 }, { label: '7 pm', value: 0 }, { label: '8 pm', value: 9 }])
    expect([c.total, c.busiest, c.note]).toEqual([19, 1, 'Most at 6 pm'])
  })
  it('names the earliest of a tie', () => {
    expect(comingHours([at(19, 5), at(18, 5)], now).note).toBe('Most at 6 pm')
  })
  it('tells nobody planned from everybody already past', () => {
    expect(comingHours([], now).note).toBe('Nobody yet')
    expect(comingHours([at(9, 4)], now)).toMatchObject({ hours: [], total: 0, busiest: -1, note: 'Nobody else today' })
  })
  it('gives a bar two hours on a long day, named for its first', () => {
    const c = comingHours([at(18, 3), at(21, 5), at(22, 6), { hour_start: '2026-12-27T09:00:00+05:30', planned_count: 2 }], now)
    expect(c.hours).toHaveLength(9)
    expect(c.hours.slice(0, 3)).toEqual([{ label: 'Now', value: 3 }, { label: '7 pm', value: 0 }, { label: '9 pm', value: 11 }])
    expect(c.note).toBe('Most at 9 pm')
  })
  it('keeps three digit counts apart on a 300px chart', () => {
    for (let last = 18; last <= 23; last++) {
      const c = comingHours([at(last, 100), at(last - 1, 100)], Date.parse('2026-12-26T00:40:00+05:30'))
      // Three digits at 14px are about 27px.
      expect(300 / c.hours.length).toBeGreaterThanOrEqual(27)
    }
  })
  it('labels hours with people before empty ones', () => {
    const c = comingHours([at(18, 4), at(21, 9), at(23, 2), { hour_start: '2026-12-27T03:00:00+05:30', planned_count: 11 }], now)
    // 11 bars, a label every second one at most: Now, 9 pm, 11 pm and 3 am first, then empty hours in the gaps.
    expect(c.tags).toEqual([1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1])
  })
  it('counts those with no time instead of saying nobody', () => {
    expect(comingHours([], now, 3).note).toBe('3 for yoga')
  })
  it('keeps people from this hour on, and those with no time', () => {
    expect([at(16, 1), at(17, 1), at(18, 1)].map((r) => stillComing(r.hour_start, now))).toEqual([false, true, true])
    expect(stillComing(null, now)).toBe(true)
  })
})
