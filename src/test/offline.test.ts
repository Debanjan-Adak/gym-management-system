import { onlineManager, QueryClient, type Query } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isNetworkError } from '@/lib/offline/network'
import { KEEP_MS, mayBeSaved, openSaved, toSave, wipeSaved } from '@/lib/offline/saved'
import { staleSince, staleWords } from '@/lib/offline/stale'
import { queryClient } from '@/lib/query-client'
import { useToasts } from '@/lib/toast'

const disk = vi.hoisted(() => new Map<string, unknown>())
vi.mock('idb-keyval', () => ({
  createStore: () => null,
  keys: async () => [...disk.keys()],
  get: async (k: string) => structuredClone(disk.get(k)),
  set: async (k: string, v: unknown) => void disk.set(k, structuredClone(v)),
  del: async (k: string) => void disk.delete(k),
  clear: async () => disk.clear(),
}))

beforeEach(() => { disk.clear(); vi.useFakeTimers() })
afterEach(async () => { await wipeSaved(); vi.useRealTimers() })

describe('what may be saved', () => {
  it('saves named results', () => {
    for (const key of [['auth', 'roles', 'u'], ['member', 'u', 'attendance', 'all-times'], ['member', 'u', 'arrival-vote', '2026-12-27'], ['owner', 'finance-summary', 'a', 'b'], ['staff', 'directory', false], ['public', 'profile'], ['occupancy'], ['nutrition', 'day', '2026-12-27']])
      expect(mayBeSaved(key), key.join()).toBe(true)
  })
  it('never saves the private ones, or anything not named', () => {
    for (const key of [['health', 'u'], ['progress', 'u'], ['chat', 'u', 'list'], ['community', 'u', 'mine'], ['register', 'token'], ['trainer-logins'], ['staff', 'photo', 'p'], ['staff', 'gender-address', 'u'], ['staff', 'my-pay', 'm'], ['owner', 'staff-pay', 'payroll', 'm'], ['owner', 'devices'], ['owner', 'device-mappings'], ['owner', 'device-settings'], ['owner', 'enrollment-queue'], ['owner', 'invitations'], ['owner', 'registration', 'id'], ['owner', 'reservations'], ['owner', 'event-log-range'], ['member', 'u', 'goal-weight'], ['member', 'u', 'complaint', 'id', 'comments'], ['nutrition', 'target', 'u'], ['markr'], ['something-new'], ['constructor', 'x']])
      expect(mayBeSaved(key), key.join()).toBe(false)
  })
})

describe('saved results', () => {
  it('come back after closing the app, Maps included, and a failed refetch still saves the good data', async () => {
    const first = new QueryClient()
    await openSaved(first, 'u1')
    first.setQueryData(['owner', 'directory'], new Map([['a', 1]]))
    first.setQueryData(['health', 'u1'], { weight: 60 })
    await first.fetchQuery({ queryKey: ['owner', 'directory'], staleTime: 0, retry: false, queryFn: () => Promise.reject(new TypeError('Failed to fetch')) }).catch(() => {})
    first.setQueryData(['occupancy'], 4)
    await vi.advanceTimersByTimeAsync(1100)
    const next = new QueryClient()
    await openSaved(next, 'u1')
    expect(next.getQueryData(['owner', 'directory'])).toEqual(new Map([['a', 1]]))
    expect(next.getQueryData(['health', 'u1'])).toBeUndefined()
  })
  it('are dropped after 7 days', async () => {
    const first = new QueryClient()
    await openSaved(first, 'u1')
    first.setQueryData(['occupancy'], 4)
    await vi.advanceTimersByTimeAsync(1100)
    vi.setSystemTime(Date.now() + KEEP_MS + 1)
    expect(toSave(first)).toEqual([])
    const next = new QueryClient()
    await openSaved(next, 'u1')
    expect(next.getQueryData(['occupancy'])).toBeUndefined()
  })
  it('are wiped on logout and not written again', async () => {
    const client = new QueryClient()
    await openSaved(client, 'u1')
    client.setQueryData(['occupancy'], 4)
    await vi.advanceTimersByTimeAsync(1100)
    expect(disk.size).toBe(1)
    client.setQueryData(['occupancy'], 5) // a write is waiting
    await wipeSaved()
    client.clear()
    await vi.advanceTimersByTimeAsync(5000)
    expect(disk.size).toBe(0)
  })
  it('are dropped when another user logs in, and when an older build saved them', async () => {
    disk.set('other', { build: 'dev', queries: [] })
    disk.set('u1', { build: 'older', queries: [] })
    await openSaved(new QueryClient(), 'u1')
    expect([...disk.keys()]).toEqual([])
  })
})

describe('the older look', () => {
  const query = (error: unknown, over = {}) => ({ state: { data: 1, dataUpdatedAt: 500, fetchStatus: 'idle', error, ...over }, getObserversCount: () => 1 }) as unknown as Query
  it('is on when the browser is offline or the connection failed a result on screen', () => {
    expect(staleSince(false, [query(null)])).toBe(500)
    expect(staleSince(false, [])).toBe(0)
    expect(staleSince(true, [query({ message: 'TypeError: Failed to fetch' }), query(null, { dataUpdatedAt: 200 })])).toBe(200)
    expect(staleSince(true, [query({ name: 'TimeoutError', message: 'signal timed out' })])).toBe(500)
  })
  it('stays off for a slow request and for an answer from the server', () => {
    expect(staleSince(true, [query(null, { fetchStatus: 'fetching' })])).toBeNull()
    expect(staleSince(true, [query({ message: 'new row violates row-level security policy' })])).toBeNull()
    expect(staleSince(true, [query({ message: 'canceling statement due to statement timeout' })])).toBeNull()
    expect(staleSince(true, [query(new Error('Internal Server Error'))])).toBeNull()
    expect(isNetworkError(new TypeError("Cannot read properties of undefined"))).toBe(false)
  })
  it('counts only what is on screen', () => {
    const unseen = { ...query({ message: 'Failed to fetch' }), getObserversCount: () => 0 } as unknown as Query
    expect(staleSince(true, [unseen])).toBeNull()
  })
  it('says the day only when it is not today', () => {
    const now = new Date('2026-12-27T12:00:00+05:30')
    expect(staleWords(Date.parse('2026-12-27T10:42:00+05:30'), now)).toBe('Currently offline. Updated 10:42 am')
    expect(staleWords(Date.parse('2026-12-26T10:42:00+05:30'), now)).toMatch(/^Currently offline\. Updated Sat,? 26 Dec, 10:42 am$/)
  })
})

describe('a save without internet', () => {
  it('fails at once, never waits to go out later, and says it was not saved', async () => {
    onlineManager.setOnline(false)
    const run = queryClient.getMutationCache().build(queryClient, { mutationFn: () => Promise.reject(new TypeError('Failed to fetch')) })
    await expect(run.execute(undefined)).rejects.toThrow('Failed to fetch')
    expect(run.state.isPaused).toBe(false)
    expect(useToasts.getState().toasts.map((t) => t.title)).toEqual(['Not saved'])
    useToasts.getState().clear()
    onlineManager.setOnline(true)
  })
})
