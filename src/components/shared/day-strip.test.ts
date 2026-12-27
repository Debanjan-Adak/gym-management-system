import { describe, expect, it } from 'vitest'
import { stripDays } from './day-strip'

const today = '2026-12-28' // a Monday
const last7 = ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']

describe('stripDays', () => {
  it('ends today, so a Monday still shows yesterday', () => expect(stripDays(today, today)).toEqual(last7))
  it('keeps the same seven for a day three days ago', () => expect(stripDays('2026-12-25', today)).toEqual(last7))
  it('puts a day a month ago in the middle', () => {
    const days = stripDays('2026-11-28', today)
    expect(days).toHaveLength(7)
    expect([days[0], days[3], days[6]]).toEqual(['2026-11-25', '2026-11-28', '2026-12-01'])
  })
  it('starts at the first allowed day', () => {
    const days = stripDays('2026-01-01', today, '2026-01-01')
    expect([days.length, days[0], days[6]]).toEqual([7, '2026-01-01', '2026-01-07'])
  })
})
