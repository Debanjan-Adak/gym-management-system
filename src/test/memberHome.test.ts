import { describe, expect, it } from 'vitest'
import { homeSlides, nextClosure } from '@/features/member/home-slides'
import { monthStats, weekOf } from '@/features/member/attendance-stats'

const all = {
  today: null, closed: null, hasMembership: true, urgent: false, needsHealth: false, hasFoodGoal: false, hasRecord: false, hasWeightGoal: false,
  hasBoard: true, hasPost: true, newPost: false, reducedMotion: false,
}

describe('homeSlides', () => {
  it('shows membership, leaderboard and the newest post and moves by itself', () => {
    expect(homeSlides(all)).toEqual({ slides: ['membership', 'leaderboard', 'post'], auto: true })
  })
  it('skips slides with no data', () => {
    expect(homeSlides({ ...all, hasMembership: false, hasBoard: false, hasPost: false })).toEqual({ slides: [], auto: false })
    expect(homeSlides({ ...all, hasBoard: false, hasPost: false })).toEqual({ slides: ['membership'], auto: false })
  })
  it('keeps an expiring or expired membership first and still', () => {
    const r = homeSlides({ ...all, urgent: true, today: 'done', closed: 'soon' })
    expect(r.slides.slice(0, 3)).toEqual(['membership', 'today', 'closed'])
    expect(r.auto).toBe(false)
  })
  it('puts being in the gym, then a closed gym, before everything and stays there', () => {
    expect(homeSlides({ ...all, today: 'in', urgent: true })).toMatchObject({ slides: ['today', 'membership', 'leaderboard', 'post'], auto: false })
    expect(homeSlides({ ...all, closed: 'today', today: 'session' })).toMatchObject({ slides: ['closed', 'today', 'membership', 'leaderboard'], auto: false })
  })
  it('never shows more than four, the ones that matter now', () => {
    const r = homeSlides({ ...all, today: 'done', closed: 'soon', needsHealth: true, hasFoodGoal: true, hasRecord: true, hasWeightGoal: true })
    expect(r.slides).toEqual(['today', 'closed', 'health', 'membership'])
  })
  it('shows one goal at a time: calories, then the record, then the weight', () => {
    const goals = { ...all, hasFoodGoal: true, hasRecord: true, hasWeightGoal: true }
    expect(homeSlides(goals).slides).toEqual(['membership', 'food', 'leaderboard', 'post'])
    expect(homeSlides({ ...goals, hasFoodGoal: false }).slides[1]).toBe('record')
    expect(homeSlides({ ...goals, hasFoodGoal: false, hasRecord: false }).slides[1]).toBe('weight')
  })
  it('moves a new post up', () => {
    expect(homeSlides({ ...all, newPost: true }).slides).toEqual(['post', 'membership', 'leaderboard'])
  })
  it('never moves under reduced motion', () => {
    expect(homeSlides({ ...all, reducedMotion: true }).auto).toBe(false)
  })
})

describe('nextClosure', () => {
  const sunday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0
  const days = (...d: string[]) => new Map(d.map((x) => [x, null as string | null]))
  it('finds a holiday within a week and joins the days that follow it', () => {
    // 25 and 26 Dec 2026 are Friday and Saturday; the 27th is a closed Sunday.
    const h = new Map([['2026-12-25', 'Christmas'], ['2026-12-26', null]])
    expect(nextClosure(h, sunday, '2026-12-22')).toEqual({ from: '2026-12-25', to: '2026-12-27', reason: 'Christmas', opens: '2026-12-28', now: false })
  })
  it('says nothing about a holiday further off, or an ordinary closed weekday ahead', () => {
    expect(nextClosure(days('2027-01-01'), sunday, '2026-12-22')).toBeNull()
  })
  it('counts a holiday and a weekly closed day as closed today', () => {
    expect(nextClosure(days('2026-12-22'), sunday, '2026-12-22')).toMatchObject({ now: true, opens: '2026-12-23' })
    expect(nextClosure(days(), sunday, '2026-12-27')).toMatchObject({ now: true, opens: '2026-12-28' })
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
