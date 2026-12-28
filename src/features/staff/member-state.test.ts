import { describe, expect, it } from 'vitest'
import { memberState } from './member-state'

const m = { member_class: 'ACTIVE', sub_status: 'ACTIVE' as const, sub_end: '2027-01-30' }
const today = '2026-12-28'

describe('member state pill', () => {
  it('says nothing for an ordinary active plan', () => expect(memberState(m, false, today)).toBeNull())
  it('in the gym wins', () => expect(memberState({ ...m, member_class: 'EXPIRED' }, true, today)?.label).toBe('In gym'))
  it('counts the last week down', () => expect(memberState({ ...m, sub_end: '2026-12-29' }, false, today)).toEqual({ label: '2 days left', tone: 'warn' }))
  it('names every other state', () => {
    expect(memberState({ ...m, sub_status: 'FROZEN' }, false, today)?.label).toBe('Frozen')
    expect(memberState({ ...m, member_class: 'EXPIRED' }, false, today)).toEqual({ label: 'Expired', tone: 'bad' })
  })
})
