import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
import { monthEnd, monthOf, scansByDay, shiftMonth, type StaffScan } from './staff-api'

describe('pay month', () => {
  it('is the India month, also in the hours when UTC is still in the month before', () => {
    expect(monthOf(new Date('2026-11-30T18:29:00Z'))).toBe('2026-11-01')
    expect(monthOf(new Date('2026-11-30T18:30:00Z'))).toBe('2026-12-01')
  })
  it('steps across a year', () => {
    expect([shiftMonth('2026-12-01', 1), shiftMonth('2027-01-01', -1)]).toEqual(['2027-01-01', '2026-12-01'])
  })
  it('ends on the last day, leap years too', () => {
    expect([monthEnd('2027-02-01'), monthEnd('2028-02-01'), monthEnd('2026-12-01')]).toEqual(['2027-02-28', '2028-02-29', '2026-12-31'])
  })
})

it('groups scans by person and India day, newest day first', () => {
  const scan = (member_user_id: string, check_in: string) => ({ member_user_id, check_in }) as StaffScan
  const groups = scansByDay([scan('b', '2026-12-21T03:00:00Z'), scan('a', '2026-12-21T19:00:00Z'), scan('a', '2026-12-21T03:00:00Z'), scan('a', '2026-12-21T12:00:00Z')])
  expect(groups.map((g) => [g.date, g.user_id, g.scans.length])).toEqual([['2026-12-22', 'a', 1], ['2026-12-21', 'a', 2], ['2026-12-21', 'b', 1]])
})
