import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
import { streaks } from './ActivityCalendar'

// December 2026: the 18th is a Friday, the 21st a Monday.
const weekend = (d: string) => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())
const days = (...d: number[]) => new Set(d.map((n) => `2026-12-${n}`))

describe('streaks', () => {
  it('carries Friday into Monday over the weekend', () => {
    expect(streaks(days(17, 18, 21), '2026-12-21', weekend)).toEqual({ current: 3, max: 3 })
  })
  it('does not break while today is still open', () => {
    expect(streaks(days(17, 18), '2026-12-21', weekend).current).toBe(2)
  })
  it('breaks once a whole open day is missed, and keeps the best run', () => {
    expect(streaks(days(14, 15, 16, 18), '2026-12-22', weekend)).toEqual({ current: 0, max: 3 })
  })
  it('steps over a holiday in the week', () => {
    const closed = (d: string) => weekend(d) || d === '2026-12-22'
    expect(streaks(days(21, 23), '2026-12-23', closed)).toEqual({ current: 2, max: 2 })
  })
  it('is zero with no visits', () => {
    expect(streaks(new Set(), '2026-12-23', weekend)).toEqual({ current: 0, max: 0 })
  })
})
