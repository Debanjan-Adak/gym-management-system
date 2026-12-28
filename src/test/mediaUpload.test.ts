import { describe, expect, it, vi } from 'vitest'
import { fakeClient, loadFunction, post } from './edge'

const edge = vi.hoisted(() => ({ client: {} as object }))
vi.mock('https://esm.sh/@supabase/supabase-js@2.119.0', () => ({ createClient: () => edge.client }))
vi.mock('https://esm.sh/aws4fetch@1.0.20', () => ({
  AwsClient: class {
    async sign(r: Request) { return { url: r.url } }
    async fetch() { return new Response(null, { status: 204 }) }
  },
}))

const ME = '00000000-0000-0000-0000-000000000001'
const ID = '00000000-0000-0000-0000-000000000002'
const r2 = { R2_ACCOUNT_ID: 'a', R2_BUCKET: 'b', R2_ACCESS_KEY_ID: 'k', R2_SECRET_ACCESS_KEY: 's' }

async function ask(role: string, body: object, author = ID, status = 'ACTIVE') {
  edge.client = fakeClient({ userId: ME, answer: (q) => ({ data: q.table === 'user_roles' ? [{ role, status }] : { created_by: author } }) })
  return (await loadFunction('media-upload', r2))(post(body))
}
const photo = (kind: string, extra: object = {}) => ({ kind, target_id: ID, content_type: 'image/jpeg', size: 1000, ...extra })

describe('who may upload a picture', () => {
  it.each([
    ['OWNER', 'branding', 200], ['RECEPTIONIST', 'branding', 403], ['RECEPTIONIST', 'equipment', 403],
    ['RECEPTIONIST', 'member', 200], ['TRAINER', 'member', 403], ['MEMBER', 'member', 403], ['RECEPTIONIST', 'post', 200], ['MEMBER', 'post', 403],
  ])('%s, %s: %i', async (role, kind, status) => expect((await ask(role, photo(kind))).status).toBe(status))
  it('lets the author add to their own post', async () => expect((await ask('MEMBER', photo('post'), ME)).status).toBe(200))
  it('refuses a suspended account', async () => expect((await ask('OWNER', photo('branding'), ID, 'SUSPENDED')).status).toBe(403))
  it('builds the key itself and takes only small pictures', async () => {
    expect((await (await ask('OWNER', photo('member', { key: 'branding/x.jpg' }))).json()).key).toMatch(new RegExp(`^members/${ID}/[0-9a-f-]{36}\\.jpg$`))
    expect((await ask('OWNER', photo('member', { content_type: 'image/svg+xml' }))).status).toBe(400)
    expect((await ask('OWNER', photo('member', { size: 5 * 1024 * 1024 + 1 }))).status).toBe(400)
  })
  it('holds delete to the same rules', async () => {
    const key = `branding/${ID}.png`
    expect((await ask('RECEPTIONIST', { action: 'delete', key })).status).toBe(403)
    expect((await ask('OWNER', { action: 'delete', key })).status).toBe(200)
    expect((await ask('OWNER', { action: 'delete', key: `branding/../${key}` })).status).toBe(400)
  })
})
