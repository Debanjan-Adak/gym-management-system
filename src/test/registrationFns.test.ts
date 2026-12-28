import { describe, expect, it, vi } from 'vitest'
import { fakeClient, loadFunction, post } from './edge'

const edge = vi.hoisted(() => ({ client: {} as object }))
vi.mock('https://esm.sh/@supabase/supabase-js@2.119.0', () => ({ createClient: () => edge.client }))

const TOKEN = 'a'.repeat(64)
const APPLICATION = { token: TOKEN, full_name: 'A B', email: 'a@b.test', phone: '+919000000000', form_data: { health: { consent: true } }, trainer_details: null }

async function submit(body: unknown) {
  const calls: unknown[] = []
  edge.client = fakeClient({ rpc: (_, args) => { calls.push(args); return { data: 'r1' } } })
  const res = await (await loadFunction('registration-submit'))(post(body))
  return { status: res.status, calls }
}

describe('sign-up size limits', () => {
  it('takes a normal form', async () => {
    expect(await submit(APPLICATION)).toMatchObject({ status: 201 })
  })
  it.each([
    ['a huge body', { ...APPLICATION, form_data: { note: 'x'.repeat(40_000) } }, 413],
    ['a very long name', { ...APPLICATION, full_name: 'x'.repeat(101) }, 400],
    ['a very long email', { ...APPLICATION, email: `${'x'.repeat(250)}@b.test` }, 400],
    ['a very long phone', { ...APPLICATION, phone: '9'.repeat(21) }, 400],
    ['a broken body', '{', 400],
    ['a body that is not an object', 'null', 400],
  ])('refuses %s', async (_, body, status) => {
    expect(await submit(body)).toEqual({ status, calls: [] })
  })
})

describe('checking an invitation', () => {
  const invite = { registration_type: 'MEMBER', intended_name: 'A', intended_email: null, intended_phone: null, status: 'ACTIVE', expires_at: '2999-01-01' }
  const call = async (req: Request) => {
    edge.client = fakeClient({ answer: () => ({ data: invite }) })
    const res = await (await loadFunction('registration-invitation-validate'))(req)
    return { status: res.status, body: await res.json() }
  }
  it('takes the token in a POST body, so it stays out of the address', async () => {
    expect(await call(post({ token: TOKEN }))).toMatchObject({ status: 200, body: { success: true, data: { registration_type: 'MEMBER' } } })
  })
  it('still takes it in the address for now', async () => {
    expect((await call(new Request(`https://edge.test?token=${TOKEN}`))).status).toBe(200)
  })
  it('refuses a POST with no usable token', async () => {
    expect((await call(post('{'))).status).toBe(404)
  })
})
