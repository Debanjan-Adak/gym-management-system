import { describe, expect, it } from 'vitest'
import { clientToCheck, trainerSlides } from './trainer-slides'

const quiet = { session: null, closed: null, toMark: false, disputed: false, unread: false, client: false, drafts: false, reducedMotion: false } as const

describe('trainerSlides', () => {
  it('always has the session card, which offers to book one', () => {
    expect(trainerSlides(quiet)).toEqual({ slides: ['session'], auto: false })
  })
  it('stays on a session that is going on', () => {
    expect(trainerSlides({ ...quiet, session: 'now', closed: 'today', unread: true })).toEqual({ slides: ['session', 'closed', 'chat'], auto: false })
  })
  it('puts a closed gym first when no session is on', () => {
    expect(trainerSlides({ ...quiet, session: 'today', closed: 'today' })).toEqual({ slides: ['closed', 'session'], auto: false })
  })
  it('shows four at most, what needs an answer first', () => {
    expect(trainerSlides({ ...quiet, session: 'today', closed: 'soon', toMark: true, disputed: true, unread: true, client: true, drafts: true }))
      .toEqual({ slides: ['session', 'disputed', 'chat', 'mark'], auto: true })
  })
  it('moves a session on a later day behind what waits today', () => {
    expect(trainerSlides({ ...quiet, session: 'later', toMark: true, drafts: true }).slides).toEqual(['mark', 'session', 'draft'])
  })
  it('never moves under reduced motion', () => {
    expect(trainerSlides({ ...quiet, unread: true, reducedMotion: true }).auto).toBe(false)
  })
})

describe('clientToCheck', () => {
  const c = (id: string, sub_end: string | null, last_visit: string | null, sub_status = 'ACTIVE') => ({ member_user_id: id, sub_status, sub_end, last_visit })
  const find = (...rows: ReturnType<typeof c>[]) => { const r = clientToCheck(rows, '2026-12-22', (at) => at.slice(0, 10)); return r && [r.client.member_user_id, r.why, r.days] }
  it('takes the plan that ends soonest', () => {
    expect(find(c('a', '2026-12-28', null), c('b', '2026-12-23', null), c('x', '2026-11-01', '2026-10-01'))).toEqual(['b', 'ending', 1])
  })
  it('then who has been away longest, never a client without an active plan', () => {
    expect(find(c('a', '2027-02-01', '2026-12-10'), c('b', '2027-02-01', '2026-12-01'), c('x', '2026-11-01', '2026-10-01', 'EXPIRED'))).toEqual(['b', 'away', 21])
  })
  it('says nothing when everyone is fine', () => {
    expect(find(c('a', '2027-02-01', '2026-12-20'))).toBeNull()
  })
})
