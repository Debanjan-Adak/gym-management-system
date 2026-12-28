import { describe, expect, it, vi } from 'vitest'
import { fakeClient, loadFunction, post, type Query } from './edge'

const edge = vi.hoisted(() => ({ client: {} as object }))
vi.mock('jsr:@supabase/supabase-js@2.119.0', () => ({ createClient: () => edge.client }))

const REQUEST = { id: 'r1', status: 'APPROVED', registration_type: 'MEMBER', full_name: 'A B', email: 'a@b.test', phone: '+919000000000', provisioning_status: 'NOT_STARTED', auth_user_id: null, reviewed_by: 'o1' }

/** A reader confirms finger 23 for a sign-up that has no login yet. */
async function confirm(existingLogin: string | null) {
  const writes: Query[] = []
  const created: unknown[] = []
  edge.client = fakeClient({
    answer: (q) => {
      if (q.calls.some((c) => c[0] === 'insert' || c[0] === 'update')) writes.push(q)
      if (q.table === 'registration_requests' && q.calls.some((c) => c[0] === 'maybeSingle')) return { data: REQUEST }
      if (q.table === 'registration_requests') return { data: q.calls.some((c) => c[0] === 'update') ? [{ id: 'r1' }] : [] }
      return { data: q.calls.some((c) => c[0] === 'maybeSingle') ? null : [] }
    },
    rpc: (name) => {
      if (name === 'confirm_fingerprint_enrollment') return { data: { ok: true, status: 'ENROLLED', linked: false, registration_request_id: 'r1' } }
      if (name === 'service_auth_user_by_email') return { data: existingLogin }
      return { data: {} }
    },
    auth: { admin: { createUser: async (v: unknown) => { created.push(v); return { data: { user: { id: 'new' } }, error: null } } } },
  })
  const res = await (await loadFunction('hardware-enrollment'))(post({ user_id: 23 }, { 'x-device-id': 'd', 'x-device-secret': 's' }))
  return { body: await res.json(), writes, created }
}

describe('creating the login when a finger is enrolled', () => {
  it('never takes over a login that already has that email', async () => {
    const r = await confirm('someone-else')
    expect(r.body).toMatchObject({ ok: true, status: 'ENROLLED', linked: false, reason: 'email_in_use' })
    expect(r.created).toEqual([])
    expect(r.writes.some((q) => q.table === 'user_roles')).toBe(false)
    expect(JSON.stringify(r.writes.map((q) => q.calls))).not.toContain('someone-else')
  })
  it('creates a login for a new email', async () => {
    const r = await confirm(null)
    expect(r.created).toHaveLength(1)
    expect(r.body.reason).not.toBe('email_in_use')
  })
})
