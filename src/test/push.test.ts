import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
const { phoneStatus } = await import('@/features/push/push')

const phone = { key: 'k', supported: true, ios: false, standalone: false, permission: 'default' }

describe('what the settings say about this device', () => {
  it('is honest in every state', () => {
    expect(phoneStatus(phone)).toBe('off')
    expect(phoneStatus({ ...phone, key: undefined })).toBe('not-ready')
    expect(phoneStatus({ ...phone, ios: true, supported: false })).toBe('install')
    expect(phoneStatus({ ...phone, ios: true, standalone: true })).toBe('off')
    expect(phoneStatus({ ...phone, supported: false })).toBe('unsupported')
    expect(phoneStatus({ ...phone, permission: 'denied' })).toBe('blocked')
  })
})

type Handler = (e: Record<string, unknown>) => void
const ORIGIN = 'https://app.example'

/** public/push-sw.js run against a pretend service worker. */
function worker(windows: { visibilityState: string; focused: boolean }[], userAgent = 'Mozilla/5.0 AppleWebKit Chrome/130') {
  const on: Record<string, Handler> = {}
  const clients = windows.map((w) => ({ ...w, focus: vi.fn(async () => {}), postMessage: vi.fn() }))
  const self = {
    navigator: { userAgent },
    location: { origin: ORIGIN },
    registration: { showNotification: vi.fn(async (_title: string, _options: Record<string, unknown>) => {}) },
    clients: { matchAll: async () => clients, openWindow: vi.fn(async () => {}) },
    addEventListener: (name: string, fn: Handler) => { on[name] = fn },
  }
  new Function('self', readFileSync('public/push-sw.js', 'utf8'))(self)
  const fire = async (name: string, e: Record<string, unknown>) => {
    let work: Promise<unknown> | undefined
    on[name]({ ...e, waitUntil: (p: Promise<unknown>) => { work = p } })
    await work
  }
  const push = (m: object) => fire('push', { data: { json: () => m } })
  const click = (path: unknown) => fire('notificationclick', { notification: { close: vi.fn(), data: { path } } })
  return { self, clients, push, click }
}

describe('push service worker', () => {
  const m = { title: 'New bill', body: 'Tap to see it.', tag: 'plan', path: '/member/membership?n=1' }

  it('shows the message with its tag when the app is not in front', async () => {
    const w = worker([{ visibilityState: 'hidden', focused: false }])
    await w.push(m)
    expect(w.self.registration.showNotification).toHaveBeenCalledWith('New bill', expect.objectContaining({ tag: 'plan', data: { path: m.path } }))
  })

  it('shows nothing extra when the app is in front, except where Safari demands it', async () => {
    const front = [{ visibilityState: 'visible', focused: true }]
    const chrome = worker(front)
    await chrome.push(m)
    expect(chrome.self.registration.showNotification).not.toHaveBeenCalled()
    const safari = worker(front, 'Mozilla/5.0 (iPhone) AppleWebKit/605 Version/17 Safari/604')
    await safari.push(m)
    expect(safari.self.registration.showNotification).toHaveBeenCalled()
  })

  it('opens only pages of this app, in the open window or a new one', async () => {
    const open = worker([{ visibilityState: 'hidden', focused: false }])
    await open.click('/owner/complaints?n=2')
    expect(open.clients[0].focus).toHaveBeenCalled()
    expect(open.clients[0].postMessage).toHaveBeenCalledWith({ type: 'push-open', path: '/owner/complaints?n=2' })
    const closed = worker([])
    for (const path of ['https://evil.example/x', '//evil.example/x', '/\\evil.example', 'javascript:alert(1)', undefined]) await closed.click(path)
    expect(closed.self.clients.openWindow.mock.calls).toEqual(Array(5).fill(['/']))
  })
})
