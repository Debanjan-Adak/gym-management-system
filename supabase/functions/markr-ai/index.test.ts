import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// The handler with the database stubbed: what is read, what is sent back, and what a failed read says.
let fail = false
let many = 1
let came: object[] = []
const queried: string[] = []
const logged: Record<string, unknown>[] = []
function query(table: string) {
  const result = () => {
    queried.push(table)
    if (fail && table === 'staff_dues') return { data: null, error: { message: 'boom' } }
    if (table === 'attendance_sessions') return { data: came, error: null }
    if (table === 'staff_member_directory') return { data: ['Asha', 'Ravi'].map((full_name, i) => ({ user_id: 'ab'[i], full_name, sub_status: 'ACTIVE' })), error: null }
    if (table === 'member_arrivals') return { data: [{ weekday: 1, hour: 7, came: 5, went: 2 }, { weekday: 1, hour: 18, came: 3, went: 0 }, { weekday: 2, hour: 18, came: 4, went: 0 }], error: null }
    if (table === 'user_roles') return { data: { role: 'OWNER' }, error: null }
    if (table === 'staff_dues') return { data: Array.from({ length: many }, (_, i) => ({ member_name: 'A', member_phone: String(i), invoice_number: `INV-${i}`, due_on: '2026-12-01', balance: 1500, days_overdue: 2 })), error: null }
    return { data: [], error: null, count: 0 }
  }
  const chain: unknown = new Proxy({}, {
    get: (_, key) => key === 'then' ? (ok: (v: unknown) => void) => ok(result())
      : (arg: unknown) => { if (key === 'insert') logged.push(arg as Record<string, unknown>); return chain },
  })
  return chain
}
vi.mock('https://esm.sh/@supabase/supabase-js@2.119.0', () => ({
  createClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u' } } }) }, from: query, rpc: query }),
}))

let handler: (r: Request) => Promise<Response>
beforeAll(async () => {
  // No model secrets: words alone, the fallback.
  vi.stubGlobal('Deno', { env: { get: (k: string) => (k.startsWith('CF_') ? undefined : 'x') }, serve: (h: typeof handler) => { handler = h } })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await import('./index.ts')
})
beforeEach(() => { fail = false; many = 1; came = []; queried.length = 0; logged.length = 0 })

const ask = async (body: unknown) => {
  const res = await handler(new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify(body) }))
  const raw = await res.text()
  const nl = raw.indexOf('\n')
  return { head: JSON.parse(raw.slice(0, nl)), text: raw.slice(nl + 1), type: res.headers.get('content-type') }
}
const records = () => queried.filter((t) => !['user_roles', 'ai_generation_logs'].includes(t))

describe('markr-ai handler', () => {
  it('refuses without reading any record', async () => {
    const r = await ask({ question: 'write me a java code for fibonacci' })
    expect(r.text).toBe('I can only help with your gym: its records and how this app works.')
    expect(r.head.tables).toEqual([])
    expect(records()).toEqual([])
    expect(JSON.stringify(logged)).not.toContain('fibonacci')
  })
  it('reads only the newest question from a screen that still sends the conversation', async () => {
    const r = await ask({ messages: [{ role: 'user', content: 'unpaid dues' }, { role: 'assistant', content: 'x' }, { role: 'user', content: 'write a poem' }] })
    expect(r.type).toContain('text/plain')
    expect(r.head.tables).toEqual([])
  })
  it('answers from the rows, then gives more and the source when asked', async () => {
    const first = await ask({ question: 'how much is pending' })
    expect(first.text).toBe('1 member owes ₹1,500 in all.')
    expect(first.head).toMatchObject({ tables: [], more: true, id: 't:dues' })
    expect(first.head.page).toBeUndefined()
    const more = await ask({ question: 'tell me more', last: first.head.id })
    expect(more.head.tables).toHaveLength(1)
    const source = await ask({ question: 'where did you find that', last: first.head.id })
    expect(source.head).toMatchObject({ tables: [], page: { to: '/owner/dues', label: 'Open Dues' } })
    expect(source.text).toContain('unpaid bills')
  })
  it('says it could not read, never that there is none', async () => {
    fail = true
    expect((await ask({ question: 'unpaid dues' })).text).toBe('I could not read the records just now. Try again.')
  })
  it('says so when there is nothing', async () => {
    expect((await ask({ question: 'open complaints' })).text).toBe('No complaints are open.')
  })
  it('does not pass off recent days as yesterday or last month', async () => {
    for (const question of ['how are the trainers doing yesterday', 'trainer performance last month']) {
      expect((await ask({ question })).text).toBe('I can only count that up to today. Ask for today, or for the last 7 or 30 days.')
      expect(records()).not.toContain('owner_trainer_stats')
    }
  })
  it('adds the weekdays of an hour together and names the one most arrive at', async () => {
    const r = await ask({ question: 'busy hours yesterday' })
    expect(r.text).toBe('Most members arrive at 6 pm: 7 yesterday.')
    expect(r.head.tables[0].rows).toEqual([['6 pm', 7, 0], ['7 am', 5, 2]])
  })
  it('counts only the members who came', async () => {
    came = [{ member_user_id: 'a', check_in: '2026-12-27T03:00:00Z', check_out: '2026-12-27T04:00:00Z' }, { member_user_id: 'a', check_in: '2026-12-27T12:00:00Z', check_out: '2026-12-27T12:30:00Z' }, { member_user_id: 'staff', check_in: '2026-12-27T03:00:00Z', check_out: null }]
    const r = await ask({ question: 'who came yesterday' })
    expect(r.text).toBe('1 member visited yesterday, 2 visits in all.')
    expect(r.head.tables[0].rows[0].slice(0, 4)).toEqual(['Asha', 2, 1, 45])
    came = []
    expect((await ask({ question: 'who came today' })).text).toBe('Nobody visited today.')
  })
  it('totals every row but sends the first 50', async () => {
    many = 60
    const r = await ask({ question: 'show unpaid bills' })
    expect(r.text).toBe('60 members owe ₹90,000 in all.')
    expect(r.head.tables[0].rows).toHaveLength(50)
    expect(r.head.tables[0].total).toBe(60)
  })
})
