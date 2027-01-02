// The sender's logic, with the outside world passed in so it can be tested. Logs counts and status codes only:
// never an address, a key, a name or a text.
import { message, type Data } from './texts.ts'

export type Subscription = { endpoint: string; keys: { p256dh: string; auth: string } }
export type Row = { id: string; event: string; data: Data; path: string; tag: string; seq: number; ttl: number; devices: { id: string; subscription: Subscription }[] }
export type Built = { endpoint: string; method: string; headers: Record<string, string>; body: BodyInit | null }

export type Deps = {
  secret: string | undefined
  claim: () => Promise<Row[]>
  done: (id: string, sent: boolean, gone: string[]) => Promise<void>
  /** Encrypts and signs (RFC 8291 and 8292). */
  build: (to: Subscription, payload: string, ttl: number) => Built
  fetch: typeof fetch
}

/** The browsers' own push services. A made-up address must never make this function call something else. */
export function pushAddress(endpoint: string) {
  try {
    const u = new URL(endpoint)
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return false
    return u.hostname === 'fcm.googleapis.com' || u.hostname === 'android.googleapis.com'
      || ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'].some((s) => u.hostname.endsWith(s))
  } catch {
    return false
  }
}

/** Same time for any wrong guess: both are hashed first, so the length says nothing either. */
export async function sameSecret(given: string, real: string) {
  const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
  const [a, b] = await Promise.all([hash(given), hash(real)])
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

async function deliver(row: Row, deps: Deps) {
  const text = message(row.event, row.data, row.seq)
  let delivered = 0
  const gone: string[] = []
  if (text) {
    const path = `${row.path}${row.path.includes('?') ? '&' : '?'}n=${row.id}`
    const payload = JSON.stringify({ ...text, tag: row.tag, path })
    await Promise.all(row.devices.map(async ({ id, subscription }) => {
      if (!pushAddress(subscription.endpoint)) return void gone.push(id)
      try {
        const req = deps.build(subscription, payload, row.ttl)
        const res = await deps.fetch(req.endpoint, { method: req.method, headers: req.headers, body: req.body, redirect: 'manual', signal: AbortSignal.timeout(8000) })
        if (res.ok) delivered++
        else if (res.status === 404 || res.status === 410) gone.push(id)
        else console.warn('push service answered', res.status)
      } catch (e) {
        console.warn('push not sent', e instanceof Error ? e.name : 'error')
      }
    }))
  }
  // One phone reached is enough: trying again would ring it twice.
  await deps.done(row.id, delivered > 0, gone)
  return delivered > 0
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false }, 405)
  const given = req.headers.get('x-push-secret')
  if (!deps.secret || !given || !(await sameSecret(given, deps.secret))) return json({ ok: false }, 401)
  try {
    const rows = await deps.claim()
    const results = await Promise.allSettled(rows.map((r) => deliver(r, deps)))
    const sent = results.filter((r) => r.status === 'fulfilled' && r.value).length
    return json({ ok: true, sent, not_sent: rows.length - sent })
  } catch (e) {
    console.error('send-push failed', e instanceof Error ? e.name : 'error')
    return json({ ok: false }, 500)
  }
}
