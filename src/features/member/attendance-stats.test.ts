import { describe, expect, it } from 'vitest'
import { classDaysShown } from './attendance-stats'

describe('classDaysShown', () => {
  it('is the last three weekends up to this week’s, oldest first', () => {
    const six = ['2026-12-12', '2026-12-13', '2026-12-19', '2026-12-20', '2026-12-26', '2026-12-27']
    // Monday, Saturday and Sunday of one week give the same six.
    for (const today of ['2026-12-21', '2026-12-26', '2026-12-27']) expect(classDaysShown(today)).toEqual(six)
  })
  it('crosses a month and a year', () => {
    expect(classDaysShown('2027-01-06')).toEqual(['2026-12-26', '2026-12-27', '2027-01-02', '2027-01-03', '2027-01-09', '2027-01-10'])
  })
})
