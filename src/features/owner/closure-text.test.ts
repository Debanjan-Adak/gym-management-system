import { describe, expect, it } from 'vitest'
import { closureText } from './closure-text'

const closed = new Map<string, string | null>([['2026-12-31', 'New Year'], ['2027-01-01', 'New Year'], ['2027-01-02', null], ['2027-01-26', 'Republic Day']])

describe('the message about a holiday', () => {
  it('states one day and why', () => {
    expect(closureText('2027-01-26', closed, 'Iron')).toBe('Iron is closed on Tuesday, 26 January (Republic Day).')
  })
  it('states every day of one holiday, from any of its days, and stops where the reason changes', () => {
    const both = 'Iron is closed from Thursday, 31 December to Friday, 1 January (New Year).'
    expect(closureText('2026-12-31', closed, 'Iron')).toBe(both)
    expect(closureText('2027-01-01', closed, 'Iron')).toBe(both)
  })
  it('needs no reason', () => {
    expect(closureText('2027-01-02', closed, 'Iron')).toBe('Iron is closed on Saturday, 2 January.')
  })
})
