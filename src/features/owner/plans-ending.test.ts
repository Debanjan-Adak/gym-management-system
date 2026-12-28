import { expect, it } from 'vitest'
import { endsIn, endingSoon } from './plans-ending'

it('says when a plan ends in plain words', () => {
  expect([0, 1, 3].map(endsIn)).toEqual(['Today', 'Tomorrow', '3 days'])
})
it('keeps active plans ending within 15 days, soonest first', () => {
  const m = (user_id: string, days_left: number | null, member_class = 'ACTIVE') => ({ user_id, days_left: days_left as number, member_class })
  expect(endingSoon([m('a', 9), m('b', 0), m('c', 16), m('d', 2, 'BLOCKED'), m('e', null), m('f', -1)]).map((x) => x.user_id)).toEqual(['b', 'a'])
})
