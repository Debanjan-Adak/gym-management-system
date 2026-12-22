import { describe, expect, it } from 'vitest'
import { countdown, dayHeading, splitSessions, stillNeeded } from './sessions'

const at = (s: string) => new Date(`${s}+05:30`).toISOString()
const session = (start: string, end: string, status = 'SCHEDULED') => ({ starts_at: at(start), ends_at: at(end), status })
const now = Date.parse(at('2026-12-21T09:00:00'))

describe('splitSessions', () => {
  it('groups booked sessions by India day and puts ended or cancelled ones in the past', () => {
    const { upcoming, past } = splitSessions([
      session('2026-12-23T00:15:00', '2026-12-23T01:15:00'),
      session('2026-12-21T07:00:00', '2026-12-21T08:00:00'),
      session('2026-12-21T08:30:00', '2026-12-21T09:30:00'),
      session('2026-12-21T17:00:00', '2026-12-21T18:00:00'),
      session('2026-12-22T17:00:00', '2026-12-22T18:00:00', 'CANCELLED'),
    ], now)
    expect(upcoming.map((g) => [g.day, g.rows.length])).toEqual([['2026-12-21', 2], ['2026-12-23', 1]])
    expect(past.map((s) => s.status)).toEqual(['CANCELLED', 'SCHEDULED'])
  })
})

describe('countdown', () => {
  it('counts down to today, says Now while running, and is silent otherwise', () => {
    expect(countdown(session('2026-12-21T12:45:00', '2026-12-21T13:45:00'), now)).toBe('in 3h 45m')
    expect(countdown(session('2026-12-21T09:00:30', '2026-12-21T10:00:00'), now)).toBe('in 1m')
    expect(countdown(session('2026-12-21T08:30:00', '2026-12-21T09:30:00'), now)).toBe('Now')
    expect(countdown(session('2026-12-22T09:00:00', '2026-12-22T10:00:00'), now)).toBeNull()
  })
})

describe('words', () => {
  it('names near days', () => {
    expect(dayHeading('2026-12-21', '2026-12-21')).toBe('Today')
    expect(dayHeading('2026-12-22', '2026-12-21')).toBe('Tomorrow')
  })
  it('says exactly what is missing', () => {
    expect(stillNeeded(false, false, 0)).toBe('Still needed: a client, a start time and a day.')
    expect(stillNeeded(true, false, 2)).toBe('Still needed: a start time.')
    expect(stillNeeded(true, true, 1)).toBeNull()
  })
})
