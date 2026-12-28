import { expect, test } from 'vitest'
import type { StaffDay, StaffScan } from '../staff-api'
import { sumPeriod } from './team-period'

const day = (work_date: string, over: Record<string, unknown>) => ({ work_date, scheduled: true, state: 'DONE', first_in: `${work_date}T01:00:00Z`, last_out: `${work_date}T09:00:00Z`, worked_minutes: 480, required_minutes: 480, is_late: false, is_early: false, is_short: false, override_kind: null, ...over }) as unknown as StaffDay
const scan = (d: string): StaffScan => ({ member_user_id: 'u', check_in: `${d}T01:00:00Z`, check_out: `${d}T03:00:00Z`, status: 'COMPLETED' })

test('days, lateness, absence and hours add up', () => {
  const rows = [
    day('2026-12-21', {}), day('2026-12-22', { is_late: true }),
    day('2026-12-23', { state: 'ABSENT', first_in: null, last_out: null, worked_minutes: null }),
    day('2026-12-24', { state: 'UPCOMING', first_in: null, last_out: null, worked_minutes: null }),
  ]
  expect(sumPeriod(rows, [], '2026-12-24')).toEqual({ came: 2, shifts: 3, late: 1, absent: 1, minutes: 960 })
})
test('without pay rules only the taps count, and nobody is absent', () => {
  expect(sumPeriod([], [scan('2026-12-21'), scan('2026-12-22')], '2026-12-24')).toEqual({ came: 2, shifts: null, late: 0, absent: 0, minutes: 240 })
})
