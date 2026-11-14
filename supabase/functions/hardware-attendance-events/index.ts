// Fingerprint device -> attendance. One POST per ENTRY / EXIT event.
//
// Auth: the device sends its identifier and secret in headers. The secret is hashed here and compared by
// the database function; the raw secret is never stored or logged. No Supabase user/JWT is involved, so
// this function is deployed with JWT verification off.
//
//   POST /functions/v1/hardware-attendance-events
//   Headers:  x-device-id: <device identifier>      x-device-secret: <device secret>
//   Body:     {
//               "event_id": "<uuid, unique per event: re-sending the same id is safe>",
//               "device_member_identifier": "<fingerprint/user id on the device, opaque>",
//               "event_type": "ENTRY" | "EXIT",
//               "sequence_number": <integer > 0, increasing per device>,
//               "device_timestamp": "<ISO 8601 with timezone, e.g. 2026-11-14T18:30:00+05:30>"
//             }
//
// Responses (JSON): 200 {ok:true, duplicate, status:"PROCESSED"|"REJECTED", reason}
//                   400 invalid body, 401 bad credentials, 403 device disabled,
//                   409 sequence already used by another event, 422 timestamp out of range, 500 server error.
// A REJECTED event (e.g. unknown fingerprint) is still logged and still answers 200, so the device does not retry it.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405)

  const deviceId = req.headers.get('x-device-id')?.trim()
  const secret = req.headers.get('x-device-secret')?.trim()
  if (!deviceId || !secret) return json({ ok: false, error: 'unauthorized' }, 401)

  const raw = await req.text()
  if (raw.length > 4096) return json({ ok: false, error: 'payload_too_large' }, 413)

  let body: Record<string, unknown>
  try {
    const parsed = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object')
    body = parsed
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400)
  }

  const { event_id, device_member_identifier, event_type, sequence_number, device_timestamp } = body
  const ts = typeof device_timestamp === 'string' ? new Date(device_timestamp) : null
  const problems: string[] = []
  if (typeof event_id !== 'string' || !UUID.test(event_id)) problems.push('event_id')
  if (typeof device_member_identifier !== 'string' || device_member_identifier.length < 1 || device_member_identifier.length > 100) problems.push('device_member_identifier')
  if (event_type !== 'ENTRY' && event_type !== 'EXIT') problems.push('event_type')
  if (!Number.isSafeInteger(sequence_number) || (sequence_number as number) < 1) problems.push('sequence_number')
  if (!ts || Number.isNaN(ts.getTime()) || !/[zZ]|[+-]\d{2}:?\d{2}$/.test(device_timestamp as string)) problems.push('device_timestamp')
  if (problems.length) return json({ ok: false, error: 'invalid_fields', fields: problems }, 400)

  const { data, error } = await admin.rpc('process_attendance_event', {
    p_device_identifier: deviceId,
    p_credential_hash: await sha256Hex(secret),
    p_event_id: event_id as string,
    p_member_identifier: device_member_identifier as string,
    p_event_type: event_type as 'ENTRY' | 'EXIT',
    p_sequence: sequence_number as number,
    p_device_ts: ts!.toISOString(),
    p_payload_hash: await sha256Hex(raw),
  })

  if (error) {
    console.error('process_attendance_event failed', error.code) // no payloads, no secrets in logs
    return json({ ok: false, error: 'server_error' }, 500)
  }

  const result = data as { ok: boolean; code?: string; duplicate?: boolean; status?: string; reason?: string | null }
  if (!result.ok) {
    const map: Record<string, number> = { unauthorized: 401, device_inactive: 403, sequence_conflict: 409, bad_timestamp: 422 }
    return json({ ok: false, error: result.code }, map[result.code ?? ''] ?? 400)
  }
  return json({ ok: true, duplicate: result.duplicate ?? false, status: result.status, reason: result.reason ?? null })
})
