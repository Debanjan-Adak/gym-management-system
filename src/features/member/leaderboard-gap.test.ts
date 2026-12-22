import { describe, expect, it } from 'vitest'
import { challenge, type BoardRow } from './leaderboard-gap'

const row = (rank: number, value: number, name: string, me = false, previous: number | null = null): BoardRow =>
  ({ rank, value, display_name: name, is_me: me, previous_rank: previous })

describe('challenge', () => {
  it('names the nearest member above, not the leader', () => {
    expect(challenge([row(1, 41, 'Aarav M.'), row(2, 12, 'Kabir R.'), row(3, 11, 'Diya S.', true, 6)]))
      .toEqual({ headline: '1 day behind Kabir', place: 'Your place: 3, up 3' })
  })
  it('skips members level with you', () => {
    expect(challenge([row(1, 9, 'Aarav M.'), row(2, 6, 'Meera I.'), row(2, 6, 'Diya S.', true, 1)]))
      .toEqual({ headline: '3 days behind Aarav', place: 'Your place: 2, down 1' })
  })
  it('says first place at the top', () => {
    expect(challenge([row(1, 9, 'Diya S.', true, 1)])).toEqual({ headline: 'You are in first place', place: 'Your place: 1' })
  })
  it('invites a member who is not ranked', () => {
    expect(challenge([row(1, 9, 'Aarav M.')]).headline).toBe('Visit today\nto join them')
    expect(challenge([]).headline).toBe('Visit today\nand go first')
  })
})
