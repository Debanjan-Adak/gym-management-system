import { describe, expect, it, vi } from 'vitest'
import { handle, pushAddress, type Deps, type Row } from './handler'
import { message } from './texts'

const secret = crypto.randomUUID()
const phone = (id: string, endpoint = `https://fcm.googleapis.com/fcm/send/${id}`) => ({ id, subscription: { endpoint, keys: { p256dh: 'p', auth: 'a' } } })
const row = (over: Partial<Row> = {}): Row => ({ id: 'r1', event: 'bill', data: {}, path: '/member/membership', tag: 'plan', seq: 0, ttl: 60, devices: [phone('d1')], ...over })
const call = (given: string | null = secret) => new Request('http://x', { method: 'POST', headers: given === null ? {} : { 'x-push-secret': given } })

function deps(rows: Row[], status: (url: string) => number = () => 201) {
  const queue = [...rows]
  return {
    secret,
    // As push_claim does: a row is handed out once.
    claim: vi.fn(async () => queue.splice(0, 50)),
    done: vi.fn<Deps['done']>(async () => {}),
    build: vi.fn<Deps['build']>((to, payload) => ({ endpoint: to.endpoint, method: 'POST', headers: {}, body: payload })),
    fetch: vi.fn(async (url: string | URL | Request, _init?: RequestInit) => new Response(null, { status: status(String(url)) })),
  }
}

describe('send-push', () => {
  it('turns away a wrong, missing or unset secret before touching the queue', async () => {
    const d = deps([row()])
    for (const r of [call('nope'), call(secret + 'x'), call(null)]) expect((await handle(r, d)).status).toBe(401)
    expect((await handle(call(''), { ...d, secret: undefined })).status).toBe(401)
    expect((await handle(new Request('http://x'), d)).status).toBe(405)
    expect(d.claim).not.toHaveBeenCalled()
  })

  it('sends the words, the tag and the path with its id, without following redirects', async () => {
    const d = deps([row()])
    expect(await (await handle(call(), d)).json()).toEqual({ ok: true, sent: 1, not_sent: 0 })
    expect(JSON.parse(d.build.mock.calls[0][1])).toEqual({ title: 'New bill', body: 'Tap to see it.', tag: 'plan', path: '/member/membership?n=r1' })
    expect(d.fetch.mock.calls[0][1]?.redirect).toBe('manual')
    expect(d.done).toHaveBeenCalledWith('r1', true, [])
  })

  it('switches off a phone the push service no longer knows', async () => {
    for (const status of [404, 410]) {
      const d = deps([row()], () => status)
      await handle(call(), d)
      expect(d.done).toHaveBeenCalledWith('r1', false, ['d1'])
    }
  })

  it('never calls an address outside the push services', async () => {
    const bad = ['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x', 'https://fcm.googleapis.com@evil.example/x',
      'https://fcm.googleapis.com:8443/x', 'https://169.254.169.254/latest', 'https://notpush.apple.com/x', 'file:///etc/passwd', 'nonsense']
    for (const url of bad) expect(pushAddress(url), url).toBe(false)
    for (const url of ['https://fcm.googleapis.com/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2.notify.windows.com/w/?t=1']) {
      expect(pushAddress(url), url).toBe(true)
    }
    const d = deps([row({ devices: bad.map((u, i) => phone(`d${i}`, u)) })])
    await handle(call(), d)
    expect(d.fetch).not.toHaveBeenCalled()
    expect(d.done.mock.calls[0][2]).toHaveLength(bad.length)
  })

  it('asks for a retry on a server fault or no answer, and not when one phone of two got it', async () => {
    const down = deps([row()], () => 500)
    await handle(call(), down)
    expect(down.done).toHaveBeenCalledWith('r1', false, [])
    const offline = deps([row()])
    offline.fetch.mockRejectedValue(new TypeError('no network'))
    await handle(call(), offline)
    expect(offline.done).toHaveBeenCalledWith('r1', false, [])
    const half = deps([row({ devices: [phone('d1'), phone('d2')] })], (u) => (u.endsWith('d1') ? 201 : 500))
    await handle(call(), half)
    expect(half.done).toHaveBeenCalledWith('r1', true, [])
  })

  it('two runs at once send each row once', async () => {
    const d = deps(Array.from({ length: 5 }, (_, i) => row({ id: `r${i}` })))
    await Promise.all([handle(call(), d), handle(call(), d)])
    expect(d.fetch).toHaveBeenCalledTimes(5)
    expect(new Set(d.done.mock.calls.map((c) => c[0])).size).toBe(5)
  })

  it('writes nothing private to the log', async () => {
    const log = [vi.spyOn(console, 'warn'), vi.spyOn(console, 'error'), vi.spyOn(console, 'log')].map((s) => s.mockImplementation(() => {}))
    await handle(call(), deps([row({ event: 'client_message', data: { name: 'Riya' } })], () => 500))
    const said = JSON.stringify(log.flatMap((s) => s.mock.calls))
    for (const word of ['Riya', 'fcm.googleapis', secret]) expect(said).not.toContain(word)
    log.forEach((s) => s.mockRestore())
  })
})

describe('the words', () => {
  const now = Date.parse('2027-01-07T12:00:00Z') // 5:30 pm in India
  const long = { name: 'Venkatanarasimharaju', n: 12, starts_at: '2027-01-07T13:00:00Z', end_date: '2027-01-27', at: '18:30', streak: 365, left: 145,
    diet: 'NON_VEG', rank: 112, up: 38, place: 111, visits: 1234, payments: 567 }
  const events = ['session_booked', 'session_moved', 'session_cancelled', 'session_reminder', 'plan_saved', 'plan_ending', 'bill', 'payment', 'complaint_answered',
    'trainer_message', 'client_message', 'client_new', 'client_session_booked', 'client_session_moved', 'client_session_cancelled', 'client_session_reminder',
    'complaint_new', 'signup_new', 'equipment_new', 'device_offline', 'day_done', 'coming', 'food', 'protein', 'board_up', 'board_top', 'board_close']

  it('keeps every title and body short, plain and without money or emoji', () => {
    for (const event of events) {
      // An empty row is what a half-known event gets. A board row always carries its place.
      for (const data of [long, { ...long, n: 1, left: 18, diet: null, yoga: true, rank: 4, up: 1 }, ...(event.startsWith('board') ? [] : [{}])]) {
        for (let seq = 0; seq < 6; seq++) {
          const m = message(event, data, seq, now)!
          expect(m.title.length, m.title).toBeLessThanOrEqual(35)
          expect(m.body.length, m.body).toBeLessThanOrEqual(80)
          expect(m.title + m.body).not.toMatch(/₹|INR|undefined|NaN|\p{Extended_Pictographic}/u)
        }
      }
    }
  })

  it('says the time in India and the next wording each time', () => {
    expect(message('session_reminder', { starts_at: '2027-01-07T13:00:00Z', name: 'Arjun' }, 0, now)).toEqual({ title: 'Session in 1 hour', body: '6:30 pm with Coach Arjun.' })
    expect(message('session_moved', { starts_at: '2027-01-07T13:00:00Z' }, 0, now)?.body).toBe('Now Thu 7 Jan, 6:30 pm.')
    expect(message('coming', { at: '18:30' }, 0)?.title).not.toBe(message('coming', { at: '18:30' }, 1)?.title)
    expect(message('board_up', { rank: 4, up: 2 }, 0)).toEqual({ title: 'You\'re 4th now', body: 'Up 2 places since last week. See the board.' })
  })

  it('names only food that suits the diet, and safe food when it is unknown', () => {
    const all = (diet: string | null) => [0, 1, 2, 3].map((s) => JSON.stringify([message('protein', { left: 18, diet }, s), message('food', { diet }, s)])).join()
    expect(all('VEGAN')).not.toMatch(/egg|chicken|curd|paneer/i)
    expect(all('VEG')).not.toMatch(/egg|chicken/i)
    expect(all(null)).not.toMatch(/egg|chicken|curd|paneer|soya|tofu/i)
    expect(all('NON_VEG')).toMatch(/chicken/)
  })
})
