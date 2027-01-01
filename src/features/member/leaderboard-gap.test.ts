import { describe, expect, it } from 'vitest'
import { challenge, standing, type BoardRow } from './leaderboard-gap'

const row = (rank: number, value: number, name: string, me = false, previous: number | null = null): BoardRow =>
  ({ rank, value, display_name: name, is_me: me, previous_rank: previous })

describe('challenge', () => {
  it('names the nearest member above, not the leader', () => {
    expect(challenge([row(1, 41, 'Aarav M.'), row(2, 12, 'Kabir R.'), row(3, 11, 'Diya S.', true, 6)]))
      .toEqual({ headline: '1 day behind Kabir', rank: 3 })
  })
  it('skips members level with you', () => {
    expect(challenge([row(1, 9, 'Aarav M.'), row(2, 6, 'Meera I.'), row(2, 6, 'Diya S.', true, 1)]))
      .toEqual({ headline: '3 days behind Aarav', rank: 2 })
  })
  it('says first place at the top', () => {
    expect(challenge([row(1, 9, 'Diya S.', true, 1)])).toEqual({ headline: 'You are in first place', rank: 1 })
  })
  it('invites a member who is not ranked', () => {
    expect(challenge([row(1, 9, 'Aarav M.')]).headline).toBe('Visit today\nto join them')
    expect(challenge([]).headline).toBe('Visit today\nand go first')
  })
})

describe('standing', () => {
  const top = [row(1, 41, 'Aarav M.'), row(2, 28, 'Kabir R.'), row(3, 12, 'Meera I.')]
  it('first place says how far ahead', () => {
    expect(standing([row(1, 9, 'Diya S.', true, 2), row(2, 7, 'Kabir R.')])).toEqual({ kind: 'first', rank: 1, moved: 1, line: '2 days ahead of Kabir' })
    expect(standing([row(1, 9, 'Kabir R.'), row(1, 9, 'Diya S.', true)]).line).toBe('Level with Kabir')
    expect(standing([row(1, 9, 'Diya S.', true)]).line).toBe('Nobody else is on the board')
  })
  it('top three, then up, down and no change', () => {
    expect(standing([...top.slice(0, 2), row(3, 12, 'Diya S.', true, 5)]).kind).toBe('podium')
    expect(standing([...top, row(4, 6, 'Diya S.', true, 7)])).toMatchObject({ kind: 'up', moved: 3, line: '6 days behind Meera' })
    expect(standing([...top, row(4, 6, 'Diya S.', true, 2)])).toMatchObject({ kind: 'down', moved: -2 })
    expect(standing([...top, row(4, 6, 'Diya S.', true, null)])).toMatchObject({ kind: 'steady', moved: 0 })
  })
  it('not on the board yet', () => {
    expect(standing(top)).toMatchObject({ kind: 'none', rank: null, line: 'Visit today\nto join them' })
  })
})
