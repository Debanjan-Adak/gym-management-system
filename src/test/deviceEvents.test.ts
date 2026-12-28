import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeClient, loadFunction, post } from './edge'

const edge = vi.hoisted(() => ({ client: {} as object }))
vi.mock('jsr:@supabase/supabase-js@2.119.0', () => ({ createClient: () => edge.client }))

const device = { 'x-device-id': 'reader-1', 'x-device-secret': 'secret' }
let sent: Record<string, unknown>[]
let result: object

beforeEach(() => {
  sent = []
  result = { ok: true, status: 'PROCESSED', event_type: 'ENTRY' }
  edge.client = fakeClient({ rpc: (name, args) => {
    if (name !== 'process_attendance_event') return { data: { multi: 0 } }
    sent.push(args as Record<string, unknown>)
    return { data: result }
  } })
})

const tap = async (body: unknown, headers: Record<string, string> = device) => (await loadFunction('hardware-attendance-events'))(post(body, headers))

describe('a tap from the reader', () => {
  it('reads the reader clock as India time, with or without seconds', async () => {
    await tap({ user_id: 12, date: '2026-12-27', time: '00:15' })
    expect(sent[0]).toMatchObject({ p_member_identifier: '12', p_device_ts: '2026-12-26T18:45:00.000Z' })
  })
  it('takes Unix seconds and milliseconds as the same moment', async () => {
    await tap({ user_id: '12', timestamp: 1798310700 })
    await tap({ user_id: '12', timestamp: 1798310700000 })
    expect(sent[0].p_device_ts).toBe(new Date(1798310700000).toISOString())
    expect(sent[1].p_device_ts).toBe(sent[0].p_device_ts)
  })
  it('gives a re-sent tap the same hash, so the database can tell it is a duplicate', async () => {
    for (const time of ['09:00:00', '09:00:00', '09:00:01']) await tap({ user_id: 12, date: '2026-12-27', time })
    expect(sent[1].p_payload_hash).toBe(sent[0].p_payload_hash)
    expect(sent[2].p_payload_hash).not.toBe(sent[0].p_payload_hash)
  })
  it('sends a hash of the secret, never the secret', async () => {
    await tap({ user_id: 12 })
    expect(sent[0].p_credential_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(sent[0])).not.toContain('secret')
  })
  it('refuses a time with no zone and other bad fields before touching the database', async () => {
    const res = await tap({ user_id: ' ', timestamp: '2026-12-27T09:00:00', event_type: 'IN', sequence_number: 0, event_id: '1' })
    expect(res.status).toBe(400)
    expect((await res.json()).fields).toEqual(['user_id', 'timestamp', 'event_id', 'event_type', 'sequence_number'])
    expect(sent).toEqual([])
  })
  it('turns away a reader with no secret', async () => {
    expect((await tap({ user_id: 12 }, { 'x-device-id': 'reader-1' })).status).toBe(401)
    expect(sent).toEqual([])
  })
  it('answers each database refusal with its own status', async () => {
    for (const [code, status] of [['unauthorized', 401], ['device_inactive', 403], ['sequence_conflict', 409], ['bad_timestamp', 422]] as const) {
      result = { ok: false, code }
      expect((await tap({ user_id: 12 })).status).toBe(status)
    }
  })
})
