import { describe, expect, it, vi } from 'vitest'
import { fakeClient, loadFunction, post, type Query } from './edge'

const edge = vi.hoisted(() => ({ client: {} as object, puts: [] as { url: string; body: unknown }[], status: 200 }))
vi.mock('https://esm.sh/@supabase/supabase-js@2.119.0', () => ({ createClient: () => edge.client }))
vi.mock('https://esm.sh/aws4fetch@1.0.20', () => ({
  AwsClient: class { async fetch(url: string, o: { body: unknown }) { edge.puts.push({ url, body: o.body }); return { ok: edge.status === 200, status: edge.status } } },
}))

const ME = '00000000-0000-0000-0000-000000000001'
const NEW = '00000000-0000-0000-0000-000000000009'

async function create(mine: string[], o: { found?: string; fail?: 'role' | 'note'; body?: object } = {}) {
  const calls: string[] = []
  edge.client = fakeClient({
    userId: ME,
    rpc: (name) => {
      if (name === 'service_auth_user_by_email') return { data: o.found ?? null }
      calls.push('note'); return { error: o.fail === 'note' ? { code: 'x' } : null }
    },
    answer: (q: Query) => {
      const op = q.calls[0][0]
      if (q.table === 'user_roles' && op === 'insert') { calls.push('role'); return { error: o.fail === 'role' ? { code: 'x' } : null } }
      if (q.table === 'user_roles') return { data: mine.map((role) => ({ role })) }
      calls.push('phone'); return {}
    },
    auth: { admin: {
      createUser: async (a: object) => { calls.push('create' + ('password' in a ? '+pw' : '')); return { data: { user: { id: NEW } }, error: null } },
      updateUserById: async () => { calls.push('password'); return { error: null } },
      deleteUser: async () => { calls.push('delete'); return { error: null } },
    } },
  })
  const res = await (await loadFunction('staff-account-create'))(post(o.body ?? { full_name: 'A B', email: 'a@b.in', phone: '9000000000', role: 'RECEPTIONIST' }))
  return { status: res.status, body: await res.json(), calls }
}

describe('staff-account-create', () => {
  it.each(['RECEPTIONIST', 'TRAINER', 'MEMBER'])('refuses %s', async (r) => {
    const x = await create([r])
    expect([x.status, x.calls]).toEqual([403, []])
  })
  it('notes the reset before setting the password, adds the role last', async () => {
    const x = await create(['OWNER'])
    expect(x.status).toBe(200)
    expect(x.calls).toEqual(['create', 'phone', 'note', 'password', 'role'])
    expect(x.body).toMatchObject({ success: true, user_id: NEW })
  })
  it('refuses an existing email', async () => {
    const x = await create(['OWNER'], { found: NEW })
    expect([x.status, x.body.error, x.calls]).toEqual([409, 'That email already has a login', []])
  })
  it.each(['role', 'note'] as const)('removes the login when the %s step fails', async (fail) => {
    const x = await create(['OWNER'], { fail })
    expect([x.status, x.calls.at(-1), x.body.password]).toEqual([500, 'delete', undefined])
  })
  it('refuses other roles', async () => {
    expect((await create(['OWNER'], { body: { full_name: 'A', email: 'a@b.in', phone: '9000000000', role: 'MEMBER' } })).status).toBe(400)
  })
})

const PNG = 'data:image/png;base64,' + btoa('\x89PNG\r\n\x1a\nxxxx')
const R2 = { SUPABASE_URL: 'https://myref.supabase.co', R2_ACCOUNT_ID: 'a', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's', R2_BUCKET: 'public', R2_FEEDBACK_BUCKET: 'private' }

async function send(body: object, env: Record<string, string> = R2, id: string | null = 'f1') {
  edge.puts = []
  let args: Record<string, unknown> = {}
  edge.client = fakeClient({
    userId: ME,
    rpc: (_, a) => { args = a as Record<string, unknown>; return { data: id } },
    answer: (q) => q.table === 'feedback' ? { data: { gym_name: 'G', created_at: '2026-12-27T20:00:00Z' } }
      : q.table === 'profiles' ? { data: { full_name: 'N' } } : { data: [{ role: 'MEMBER' }] },
  })
  const res = await (await loadFunction('send-feedback', env))(post({ place: 'Home', details: 'broke', gym_ref: 'evil', ...body }))
  return { status: res.status, args }
}

describe('send-feedback', () => {
  it('keys by gym and India date, stamps the gym from the server', async () => {
    const x = await send({ screenshot: PNG })
    expect([x.status, x.args.p_gym_ref]).toEqual([200, 'myref'])
    expect(edge.puts.map((p) => p.url.split('.com/')[1])).toEqual(['private/feedback/myref/2026-12-28/f1.png', 'private/feedback/myref/2026-12-28/f1.json'])
    expect(JSON.parse(String(edge.puts[1].body))).toMatchObject({ gym_ref: 'myref', gym_name: 'G', user_id: ME, user_name: 'N', role: 'MEMBER' })
  })
  it('never writes to the public bucket', async () => {
    expect((await send({}, { ...R2, R2_FEEDBACK_BUCKET: 'public' })).status).toBe(200)
    expect(edge.puts).toEqual([])
  })
  it('succeeds without the secret or when storage fails', async () => {
    expect((await send({}, { SUPABASE_URL: R2.SUPABASE_URL })).status).toBe(200)
    edge.status = 500
    expect((await send({})).status).toBe(200)
    edge.status = 200
  })
  it('limits a day, checks the bytes and lengths', async () => {
    expect((await send({}, R2, null)).status).toBe(429)
    expect((await send({ screenshot: 'data:image/png;base64,' + btoa('<svg/>') })).status).toBe(400)
    expect((await send({ place: 'x'.repeat(81) })).status).toBe(400)
    expect((await send({ details: 'x'.repeat(2001) })).status).toBe(400)
  })
})

describe('registration-decision photo', () => {
  const id = '11111111-1111-1111-1111-111111111111'
  async function decide(photo_path?: string, decision = 'APPROVE') {
    let saved: Record<string, unknown> | undefined
    edge.client = fakeClient({
      userId: ME,
      answer: (q) => {
        if (q.table === 'user_roles') return { data: [{ role: 'OWNER', status: 'ACTIVE' }] }
        const u = q.calls.find((c) => c[0] === 'update')
        if (u) { saved = u[1] as Record<string, unknown>; return { data: {} } }
        return { data: { registration_type: 'MEMBER', status: 'PENDING_REVIEW' } }
      },
    })
    const res = await (await loadFunction('registration-decision'))(post({ request_id: id, decision, photo_path, rejection_reason: 'no' }))
    return { status: res.status, saved }
  }
  const good = `members/${id}/22222222-2222-2222-2222-222222222222.jpg`
  it('keeps a good path, works without one, drops it on reject', async () => {
    expect((await decide(good)).saved?.photo_path).toBe(good)
    expect((await decide()).saved).not.toHaveProperty('photo_path')
    expect((await decide(good, 'REJECT')).saved).not.toHaveProperty('photo_path')
  })
  it.each(['members/other/a.jpg', `members/${id}/../x.jpg`, `posts/${id}/a.jpg`])('refuses %s', async (p) => {
    const r = await decide(p)
    expect([r.status, r.saved]).toEqual([400, undefined])
  })
})
