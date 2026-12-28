import { describe, expect, it, vi } from 'vitest'
import { fakeClient, loadFunction, post, type Query } from './edge'

const edge = vi.hoisted(() => ({ client: {} as object }))
vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({ createClient: () => edge.client }))

const ME = '00000000-0000-0000-0000-000000000001'
const THEM = '00000000-0000-0000-0000-000000000002'

/** `mine` are the caller's active roles, `theirs` the target's. */
async function reset(mine: string[], theirs: string[], target = THEM) {
  const changed: string[] = []
  const log: Query[] = []
  edge.client = fakeClient({
    userId: ME,
    answer: (q) => {
      if (q.table === 'audit_logs') { log.push(q); return {} }
      const id = q.calls.find((c) => c[0] === 'eq' && c[1] === 'user_id')?.[2]
      return { data: (id === ME ? mine : theirs).map((role) => ({ role })) }
    },
    auth: { admin: { updateUserById: async (uid: string) => { changed.push(uid); return { error: null } } } },
  })
  const res = await (await loadFunction('staff-set-password'))(post({ user_id: target, actor: THEM }))
  return { status: res.status, body: await res.json(), changed, log }
}

describe('who may set a temporary password', () => {
  it.each([
    ['OWNER', 'MEMBER', 200], ['OWNER', 'TRAINER', 200], ['OWNER', 'RECEPTIONIST', 200], ['OWNER', 'OWNER', 403],
    ['RECEPTIONIST', 'MEMBER', 200], ['RECEPTIONIST', 'TRAINER', 200], ['RECEPTIONIST', 'RECEPTIONIST', 403], ['RECEPTIONIST', 'OWNER', 403],
    ['TRAINER', 'MEMBER', 403], ['MEMBER', 'MEMBER', 403],
  ])('%s on %s: %i', async (mine, theirs, status) => {
    const r = await reset([mine], [theirs])
    expect(r.status).toBe(status)
    expect(r.changed).toEqual(status === 200 ? [THEM] : [])
  })
  it('keeps the front desk off a member who is also front desk', async () => {
    expect((await reset(['RECEPTIONIST'], ['MEMBER', 'RECEPTIONIST'])).status).toBe(403)
  })
  it('never resets your own', async () => {
    expect((await reset(['OWNER'], ['OWNER'], ME)).changed).toEqual([])
  })
  it('logs the caller from the login, not from the request, and never the password', async () => {
    const r = await reset(['OWNER'], ['MEMBER'])
    const row = r.log[0].calls[0][1]
    expect(row).toMatchObject({ actor_user_id: ME, entity_id: THEM })
    expect(JSON.stringify(row)).not.toContain(r.body.password)
    expect(r.body.password).toMatch(/^[A-Za-z2-9]{4}-[A-Za-z2-9]{4}-[A-Za-z2-9]{4}$/)
  })
})
