import { describe, expect, it } from 'vitest'
import { shouldPlay, throwsSparks } from './streak-moment'

const base = { ready: true, visitedToday: true, streak: 4, today: '2026-12-28', playedOn: '2026-12-27' }

describe('streak moment', () => {
  it('plays once, when today adds a day', () => {
    expect(shouldPlay(base)).toBe(true)
    expect(shouldPlay({ ...base, streak: 1, playedOn: null })).toBe(true)
    expect(shouldPlay({ ...base, playedOn: base.today })).toBe(false)
  })
  it('stays still while loading, without a visit today, and when the streak broke', () => {
    expect(shouldPlay({ ...base, ready: false })).toBe(false)
    expect(shouldPlay({ ...base, visitedToday: false })).toBe(false)
    expect(shouldPlay({ ...base, streak: 0 })).toBe(false)
  })
  it('throws sparks on day 3 and the round marks only', () => {
    expect([1, 2, 3, 4, 5, 9, 10, 25, 50, 100].filter(throwsSparks)).toEqual([3, 5, 10, 25, 50, 100])
  })
})
