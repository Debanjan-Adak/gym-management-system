import { describe, expect, it } from 'vitest'
import { homeSlides } from '@/features/member/home-slides'
import { monthStats, weekOf } from '@/features/member/attendance-stats'

const all = { hasMembership: true, urgent: false, hasBoard: true, hasCalorieTarget: true, hasPost: true, reducedMotion: false }

describe('homeSlides', () => {
  it('shows membership, leaderboard and calories and moves by itself', () => {
    expect(homeSlides(all)).toEqual({ slides: ['membership', 'leaderboard', 'calories'], auto: true })
  })
  it('shows the newest post only when there is no calorie target', () => {
    expect(homeSlides({ ...all, hasCalorieTarget: false }).slides).toEqual(['membership', 'leaderboard', 'post'])
  })
  it('skips slides with no data', () => {
    expect(homeSlides({ ...all, hasMembership: false, hasBoard: false, hasCalorieTarget: false, hasPost: false })).toEqual({ slides: [], auto: false })
    expect(homeSlides({ ...all, hasBoard: false, hasCalorieTarget: false, hasPost: false })).toEqual({ slides: ['membership'], auto: false })
  })
  it('keeps an expiring or expired membership first and still', () => {
    const r = homeSlides({ ...all, urgent: true })
    expect(r.slides[0]).toBe('membership')
    expect(r.auto).toBe(false)
  })
  it('never moves under reduced motion', () => {
    expect(homeSlides({ ...all, reducedMotion: true }).auto).toBe(false)
  })
})

describe('weekOf', () => {
  it('runs Monday to Sunday, also for a Sunday', () => {
    expect(weekOf('2026-12-20')).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'])
    expect(weekOf('2026-12-21')[0]).toBe('2026-12-21')
  })
})

describe('monthStats', () => {
  const visit = (day: string, minutes: number | null) => {
    const check_in = `${day}T07:00:00+05:30`
    return { check_in, check_out: minutes == null ? null : new Date(Date.parse(check_in) + minutes * 60_000).toISOString() }
  }
  const visits = [visit('2026-12-02', 60), visit('2026-12-10', 120), visit('2026-12-11', null), visit('2026-11-03', 30), visit('2026-11-28', 30)]

  it('compares the running month with the same days of the month before', () => {
    const s = monthStats(visits, '2026-12', '2026-12-21')
    expect(s.rows).toHaveLength(3)
    expect(s.totalMs).toBe(180 * 60_000)
    expect(s.averageMs).toBe(90 * 60_000)
    expect(s.difference).toBe(2) // 28 Nov is after the 21st, so only 3 Nov counts
    expect(s.change).toBe(200)
  })
  it('compares a finished month with the whole month before', () => {
    expect(monthStats(visits, '2026-12', '2027-01-05').change).toBe(50)
  })
  it('gives no change when the month before is empty', () => {
    const s = monthStats(visits, '2026-11', '2026-12-21')
    expect(s.change).toBeNull()
    expect(s.difference).toBeNull()
  })
})
