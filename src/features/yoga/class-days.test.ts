import { describe, expect, it } from 'vitest'
import { classCards } from './class-days'

// 26 Dec 2026 is a Saturday.
const day = (class_date: string, closed = false) => ({ class_date, closed })
const weekend = [day('2026-12-26'), day('2026-12-27')]
const pick = (days: typeof weekend, today: string) => {
  const { main, other } = classCards(days, today)
  return [main?.class_date, other?.class_date]
}

describe('classCards', () => {
  it('asks about Saturday first on Wednesday and Friday, with Sunday beside it', () => {
    expect(pick(weekend, '2026-12-23')).toEqual(['2026-12-26', '2026-12-27'])
    expect(pick(weekend, '2026-12-25')).toEqual(['2026-12-26', '2026-12-27'])
  })
  it('asks about Sunday on Saturday, with today beside it', () => {
    expect(pick(weekend, '2026-12-26')).toEqual(['2026-12-27', '2026-12-26'])
  })
  it('asks about next Saturday on Sunday, with today beside it', () => {
    expect(pick([day('2026-12-27'), day('2027-01-02')], '2026-12-27')).toEqual(['2027-01-02', '2026-12-27'])
  })
  it('passes over a closed Saturday and still shows it beside', () => {
    expect(pick([day('2026-12-26', true), day('2026-12-27')], '2026-12-23')).toEqual(['2026-12-27', '2026-12-26'])
  })
  it('takes the first day when both are closed, and has nothing to show with no days', () => {
    expect(pick([day('2026-12-26', true), day('2026-12-27', true)], '2026-12-23')).toEqual(['2026-12-26', '2026-12-27'])
    expect(pick([], '2026-12-23')).toEqual([undefined, undefined])
  })
})
