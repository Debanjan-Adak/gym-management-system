import { describe, expect, it } from 'vitest'
import { exactINR, splitCuts, type CutDay, type CutMonth, type CutRules } from './salary'

const day = (work_date: string, over: Partial<CutDay> = {}): CutDay => ({
  work_date, scheduled: true, state: 'DONE', bad_day: false, is_late: false, is_early: false, is_short: false,
  late_minutes: 0, early_minutes: 0, short_minutes: 0, ...over,
})
const late = (d: string, m = 25) => day(d, { bad_day: true, is_late: true, late_minutes: m })
const absent = (d: string, asCut = false) => day(d, { state: 'ABSENT', bad_day: asCut })
const rules: CutRules = { count_late: true, count_early: true, count_short: true, count_absent: true, absent_mode: 'FULL_DAY' }
const month = (over: Partial<CutMonth>): CutMonth => ({ monthly_salary: 10000, cut_mode: 'DAY_PCT', cut_percent: 50, flat_after_count: 3, working_days: 26, bad_days: 0, total_cut: 0, ...over })
const sum = (rows: { amount: number | null }[]) => Math.round(rows.reduce((t, r) => t + (r.amount ?? 0), 0) * 100) / 100

describe('splitCuts', () => {
  it('DAY_PCT: each bad day is that percent of one day, and the rows add up to the total through rounding', () => {
    // 10000 / 26 = 384.615..., half of it 192.3077 three times = 576.92
    const rows = splitCuts(month({ bad_days: 3, total_cut: 576.92 }), [late('2026-12-01'), late('2026-12-02'), late('2026-12-03')], rules)
    expect(rows.map((r) => r.amount)).toEqual([192.31, 192.31, 192.3])
    expect(sum(rows)).toBe(576.92)
    expect(rows[0]).toMatchObject({ date: '2026-12-01', reason: 'Late by 25m' })
  })
  it('MONTH_PCT: each bad day is that percent of the salary', () => {
    const rows = splitCuts(month({ cut_mode: 'MONTH_PCT', cut_percent: 2, bad_days: 2, total_cut: 400 }), [late('2026-12-01'), late('2026-12-02')], rules)
    expect(rows.map((r) => r.amount)).toEqual([200, 200])
  })
  it('FLAT_AFTER_N: one monthly cut, no invented per day amount', () => {
    const days = [late('2026-12-01'), late('2026-12-02'), late('2026-12-03')]
    const rows = splitCuts(month({ cut_mode: 'FLAT_AFTER_N', flat_after_count: 2, cut_percent: 10, bad_days: 3, total_cut: 1000 }), days, rules)
    expect(rows.map((r) => r.amount)).toEqual([null, null, null, 1000])
    expect(rows[3]).toMatchObject({ date: null, reason: 'More than 2 bad days: 10% of the salary, once' })
    expect(rows[0].without).toBe('In the monthly cut')
  })
  it('FLAT_AFTER_N within the allowance: days are listed, nothing is cut', () => {
    const rows = splitCuts(month({ cut_mode: 'FLAT_AFTER_N', flat_after_count: 3, bad_days: 1 }), [late('2026-12-01')], rules)
    expect(rows).toEqual([{ date: '2026-12-01', reason: 'Late by 25m', amount: null, without: 'No cut, 3 allowed' }])
  })
  it('a full-day absence loses one day of pay, next to other cuts', () => {
    const rows = splitCuts(month({ monthly_salary: 7800, bad_days: 1, total_cut: 450 }), [absent('2026-12-01'), late('2026-12-02')], rules)
    expect(rows.map((r) => [r.reason, r.amount])).toEqual([['Absent', 300], ['Late by 25m', 150]])
  })
  it('an absence counted as a bad day is cut like one', () => {
    const rows = splitCuts(month({ monthly_salary: 7800, bad_days: 1, total_cut: 150 }), [absent('2026-12-01', true)], { ...rules, absent_mode: 'CUT' })
    expect(rows.map((r) => r.amount)).toEqual([150])
  })
  it('lists left early and short, only what the rules count', () => {
    const d = day('2026-12-01', { bad_day: true, is_late: true, late_minutes: 20, is_early: true, early_minutes: 65, is_short: true, short_minutes: 85 })
    expect(splitCuts(month({ bad_days: 1, total_cut: 192.31 }), [d], { ...rules, count_late: false })[0].reason).toBe('Left 1h 5m early, 1h 25m short')
  })
  it('skips days off and absences that are not counted', () => {
    expect(splitCuts(month({}), [day('2026-12-06', { scheduled: false, state: 'OFF' }), absent('2026-12-01')], { ...rules, count_absent: false })).toEqual([])
  })
  it('says when the cuts stop at the salary', () => {
    const days = ['01', '02', '03'].map((d) => late(`2026-12-${d}`))
    const rows = splitCuts(month({ monthly_salary: 1000, cut_mode: 'MONTH_PCT', cut_percent: 50, bad_days: 3, total_cut: 1000 }), days, rules)
    expect(rows.at(-1)).toMatchObject({ reason: 'Cuts stop at the salary', amount: -500 })
    expect(sum(rows)).toBe(1000)
  })
  it('writes paise only when there are any', () => {
    expect([exactINR(192.3), exactINR(1000)]).toEqual(['₹192.30', '₹1,000'])
  })
})
