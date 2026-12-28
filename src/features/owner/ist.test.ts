import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addDays, clock12, daysLeftText, istParts, istStart, mondayOf, planDaysLeft, todayIst } from './ist'

describe('IST days', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('changes day at India midnight, 18:30 UTC', () => {
    expect(istParts('2026-12-31T18:29:59Z')).toEqual({ date: '2026-12-31', minutes: 1439, dow: 3 })
    expect(istParts('2026-12-31T18:30:00Z')).toEqual({ date: '2027-01-01', minutes: 0, dow: 4 })
    vi.setSystemTime(new Date('2026-12-26T18:30:00Z'))
    expect(todayIst()).toBe('2026-12-27')
  })
  it('counts a plan ending today as 0 days, just after and just before India midnight', () => {
    for (const now of ['2026-12-27T00:05:00+05:30', '2026-12-27T23:55:00+05:30']) {
      vi.setSystemTime(new Date(now))
      expect([planDaysLeft('2026-12-27'), planDaysLeft('2026-12-28'), planDaysLeft('2026-12-26')]).toEqual([0, 1, -1])
    }
  })
  it('counts both today and the last day in "days left"', () => {
    expect([daysLeftText(0), daysLeftText(1), daysLeftText(6)]).toEqual(['Ends today', '2 days left', '7 days left'])
  })
  it('moves across months, years and a leap day', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28')
  })
  it('puts Sunday at the end of its week', () => {
    expect([mondayOf('2026-12-27'), mondayOf('2026-12-28')]).toEqual(['2026-12-21', '2026-12-28'])
  })
  it('starts an India date at 18:30 UTC the day before', () => {
    expect(new Date(istStart('2026-12-01')).toISOString()).toBe('2026-11-30T18:30:00.000Z')
  })
  it('reads noon and midnight on a 12 hour clock', () => {
    expect([clock12(0), clock12(720), clock12(1439)]).toEqual(['12:00 AM', '12:00 PM', '11:59 PM'])
  })
})
