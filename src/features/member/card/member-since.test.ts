import { describe, expect, it } from 'vitest'
import { memberSince, sinceText } from './member-since'

const subs = [{ start_date: '2026-03-01' }, { start_date: '2025-11-15' }, { start_date: '2027-05-01' }]

describe('member since', () => {
  it('is the earliest plan start', () => {
    expect(memberSince(subs, '2026-01-01T00:00:00Z', '2027-01-01')).toBe('2025-11-15')
  })
  it('falls back to the day the account was made, in India time', () => {
    expect(memberSince([], '2026-01-31T20:00:00Z', '2027-01-01')).toBe('2026-02-01')
    expect(memberSince([{ start_date: '2027-05-01' }], '2026-12-30T05:00:00Z', '2027-01-01')).toBe('2026-12-30')
  })
  it('says nothing until the plans are read, or with no date at all', () => {
    expect(memberSince(undefined, '2026-01-01T00:00:00Z', '2027-01-01')).toBeNull()
    expect(memberSince([], null, '2027-01-01')).toBeNull()
  })
  it('is written as month and year', () => {
    expect(sinceText('2025-11-15')).toBe('Nov 2025')
  })
})
