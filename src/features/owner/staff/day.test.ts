import { describe, expect, it } from 'vitest'
import type { StaffDay, StaffScan } from '../staff-api'
import { hm, judgeDay } from './day'

const day = (over: { [K in keyof StaffDay]?: StaffDay[K] | null }) => ({
  state: 'DONE', scheduled: true, required_minutes: 480, worked_minutes: 480, first_in: '2026-12-21T00:30:00Z', last_out: '2026-12-21T08:30:00Z',
  is_late: false, is_early: false, is_short: false, override_kind: null, ...over,
}) as StaffDay
const scan = (over: Partial<StaffScan>): StaffScan => ({ member_user_id: 'u', check_in: '2026-12-21T00:30:00Z', check_out: '2026-12-21T08:30:00Z', status: 'COMPLETED', ...over })

describe('judgeDay', () => {
  it('counts overtime only beyond the required minutes of a scheduled day', () => {
    expect(judgeDay(day({ worked_minutes: 610 }), [], false)).toMatchObject({ label: 'On time', overtime: 130 })
    expect(judgeDay(day({}), [], false).overtime).toBeNull()
    expect(judgeDay(day({ state: 'OFF', scheduled: false, worked_minutes: 600 }), [], false)).toMatchObject({ label: 'Day off', overtime: null, present: true })
  })

  it('gives no overtime when there are no required minutes', () => {
    expect(judgeDay(day({ required_minutes: null, worked_minutes: 600 }), [], false).overtime).toBeNull()
    expect(judgeDay(day({ required_minutes: 0, worked_minutes: 600 }), [], false).overtime).toBeNull()
  })

  it('shows someone still inside, late or not, with no out time and no overtime', () => {
    const j = judgeDay(day({ state: 'INSIDE', is_late: true, worked_minutes: 700, last_out: null }), [scan({ check_out: null, status: 'ACTIVE' })], true)
    expect(j).toMatchObject({ label: 'Inside', late: true, out: null, overtime: null, present: true })
  })

  it('does not trust an auto-closed exit', () => {
    const j = judgeDay(day({ worked_minutes: 720, is_early: true }), [scan({ status: 'MANUALLY_CLOSED' })], false)
    expect(j).toMatchObject({ label: 'Auto-closed', worked: null, overtime: null, early: false })
  })

  it('trusts times the owner typed over an auto-closed scan', () => {
    expect(judgeDay(day({ override_kind: 'TIMES', worked_minutes: 540 }), [scan({ status: 'MANUALLY_CLOSED' })], false)).toMatchObject({ label: 'On time', overtime: 60 })
  })

  it('marks an absent day', () => {
    expect(judgeDay(day({ state: 'ABSENT', first_in: null, last_out: null, worked_minutes: null }), [], false))
      .toMatchObject({ label: 'Absent', absent: true, present: false, worked: null, overtime: null })
  })

  it('prefers late over left early', () => {
    expect(judgeDay(day({ is_late: true, is_early: true }), [], false).label).toBe('Late')
    expect(judgeDay(day({ is_early: true }), [], false).label).toBe('Left early')
  })

  it('reads plain scans for someone without pay rules, and never calls them absent', () => {
    expect(judgeDay(undefined, [scan({})], false)).toMatchObject({ label: 'Present', worked: 480, overtime: null })
    expect(judgeDay(undefined, [scan({ check_out: null, status: 'ACTIVE' })], false)).toMatchObject({ label: 'No exit scan', worked: null })
    expect(judgeDay(undefined, [], true)).toMatchObject({ label: 'No pay rules', present: false, absent: false })
  })
})

describe('hm', () => {
  it('writes hours and minutes', () => expect([hm(45), hm(120), hm(538)]).toEqual(['45m', '2h', '8h 58m']))
})
