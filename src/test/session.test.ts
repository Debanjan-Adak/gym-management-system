import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearLoginEnded, loginEnded, signedOut, signOutHere } from '@/lib/supabase/loginEnded'
import { callFunction } from '@/lib/supabase/functions'
import { UNAVAILABLE } from '@/lib/trouble'

const auth = vi.hoisted(() => ({ getSession: vi.fn(), refreshSession: vi.fn(), signOut: vi.fn() }))
const kept = vi.hoisted(() => ({ value: null as unknown }))
vi.mock('@/lib/supabase/client', () => ({ supabase: { auth }, keptSession: () => kept.value }))

const fetching = vi.fn()
const answer = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status })
const sent = () => fetching.mock.calls.map((c) => (c[1] as { headers: Record<string, string> }).headers.Authorization)
const call = () => callFunction<{ success?: boolean; error?: string }>('x', { asUser: true })
const refused = (name: string, status?: number) => ({ data: { session: null }, error: { __isAuthError: true, name, status } })

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('fetch', fetching)
  vi.stubGlobal('navigator', { onLine: true })
  kept.value = null
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 'old' } } })
  auth.signOut.mockResolvedValue({ error: null })
  clearLoginEnded()
})

describe('a call refused with 401', () => {
  it('renews the login once and asks again', async () => {
    fetching.mockResolvedValueOnce(answer(401)).mockResolvedValueOnce(answer(200, { success: true }))
    auth.refreshSession.mockResolvedValue({ data: { session: { access_token: 'new' } }, error: null })
    expect((await call()).status).toBe(200)
    expect(sent()).toEqual(['Bearer old', 'Bearer new'])
    expect(auth.signOut).not.toHaveBeenCalled()
  })

  it('asks no third time when it is refused again, and keeps the login', async () => {
    fetching.mockImplementation(async () => answer(401))
    auth.refreshSession.mockResolvedValue({ data: { session: { access_token: 'new' } }, error: null })
    expect((await call()).status).toBe(401)
    expect(fetching).toHaveBeenCalledTimes(2)
    expect(auth.signOut).not.toHaveBeenCalled()
  })

  it.each([['AuthApiError', 400], ['AuthApiError', 403], ['AuthSessionMissingError', 400]])('logs out this device only when the session is gone (%s %i)', async (name, status) => {
    fetching.mockResolvedValue(answer(401))
    auth.refreshSession.mockResolvedValue(refused(name, status))
    const r = await call()
    expect(r.data.error).toBe('Your login ended. Sign in again.')
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(loginEnded()).toBe(true)
    expect(fetching).toHaveBeenCalledTimes(1)
  })

  it.each([['AuthRetryableFetchError', 0], ['AuthRetryableFetchError', 503], ['AuthApiError', 429], ['AuthApiError', 500]])('never logs out when the renewal got no real answer (%s %i)', async (name, status) => {
    fetching.mockResolvedValue(answer(401))
    auth.refreshSession.mockResolvedValue(refused(name, status))
    expect((await call()).status).toBe(0)
    expect(auth.signOut).not.toHaveBeenCalled()
    expect(loginEnded()).toBe(false)
  })
})

describe('no answer', () => {
  it('a dead network never logs out', async () => {
    fetching.mockRejectedValue(new TypeError('Failed to fetch'))
    const r = await call()
    expect(r).toEqual({ status: 0, data: { success: false, error: UNAVAILABLE } })
    expect(auth.refreshSession).not.toHaveBeenCalled()
    expect(auth.signOut).not.toHaveBeenCalled()
  })
  it('a phone with no connection keeps its own words', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    fetching.mockRejectedValue(new TypeError('Failed to fetch'))
    expect((await call()).data.error).toBe('No connection')
  })
  it('a 5xx says currently unavailable', async () => {
    fetching.mockResolvedValue(answer(500, { success: false, error: 'boom' }))
    expect((await call()).data).toEqual({ success: false, error: UNAVAILABLE })
  })
  it('offline with an expired token is not "not signed in"', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } })
    kept.value = { refresh_token: 'r' }
    expect((await call()).status).toBe(0)
    expect(fetching).not.toHaveBeenCalled()
  })
})

describe('logging out', () => {
  it('ends the login on this device only, and is not reported as an ended login', async () => {
    auth.signOut.mockImplementation(async () => { signedOut(); return { error: null } })
    await signOutHere()
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(loginEnded()).toBe(false)
  })
  it('a login ended by the server is reported', () => {
    signedOut()
    expect(loginEnded()).toBe(true)
  })
})
