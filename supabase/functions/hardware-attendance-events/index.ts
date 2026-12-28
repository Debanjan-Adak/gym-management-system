// Fingerprint reader -> ESP32 -> this function. One POST per tap.
//
// The simplest request is just the person's id on the device:
//
//   POST /functions/v1/hardware-attendance-events
//   Headers:  x-device-id: <device id>     x-device-secret: <device secret>
//   Body:     { "user_id": "12" }
//
// The first tap of a person is their ENTRY, the next tap is their EXIT. Members are signed out automatically
// 12 hours after they entered. Trainers are tracked as present and are never auto-signed-out.
//
// Optional body fields (the device may send any of them):
//   "timestamp"        when the tap happened: ISO 8601 with a time zone, or Unix seconds / milliseconds.
//                      Omit it and the server time is used. Send it when the device buffers taps offline, so a
//                      re-sent tap is recognised as the same tap.
//   "event_type"       "ENTRY" or "EXIT" to force the direction instead of letting the server decide.
//   "event_id"         your own UUID for the tap (re-sending the same id is safe).
//   "sequence_number"  your own counter (whole number, 1 or more).
//   "date" + "time"    the device clock in India time, e.g. "date":"2026-11-22","time":"18:05:09" (seconds optional).
//                      Used when "timestamp" is not sent. The device's time is what gets recorded.
// Aliases: "device_member_identifier" = "user_id", "device_timestamp" = "timestamp".
//
// Responses: 200 {ok:true, duplicate, status:"PROCESSED"|"REJECTED", reason, event_type, person,
//                 multi: 1|0, changes:[{id,name,status:"a"|"b"|"f"|"e"}], removed:[ids]}
//            "changes" lists ids whose name or status changed since this reader's last call; "multi" is the owner's
//            "more than one visit a day" switch. Reasons include already_visited_today when multi is 0.
//            400 invalid body, 401 bad credentials, 403 device disabled,
//            409 sequence already used by another tap, 422 timestamp out of range, 500 server error.
// A REJECTED tap (unknown fingerprint, tapped twice within 10 s, ...) is logged and answers 200: do not retry it.

import { createClient } from 'jsr:@supabase/supabase-js@2.119.0'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const ISO_WITH_ZONE = /[zZ]$|[+-]\d{2}:?\d{2}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^\d{2}:\d{2}(:\d{2})?$/

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

/** ISO string with zone, or Unix seconds/milliseconds. Returns null if it is not a usable time. */
function parseTime(v: unknown): Date | null {
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v < 1e12 ? v * 1000 : v)
  if (typeof v === 'string' && ISO_WITH_ZONE.test(v)) {
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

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

  const idRaw = body.user_id ?? body.device_member_identifier
  const userId = typeof idRaw === 'number' && Number.isSafeInteger(idRaw) ? String(idRaw) : idRaw
  // Device clock as separate date and time (India time, no zone) -> one ISO string.
  const dateTime =
    typeof body.date === 'string' && DATE.test(body.date) && typeof body.time === 'string' && TIME.test(body.time)
      ? `${body.date}T${body.time.length === 5 ? `${body.time}:00` : body.time}+05:30`
      : undefined
  const tsRaw = body.timestamp ?? body.device_timestamp ?? dateTime
  const ts = tsRaw === undefined || tsRaw === null ? null : parseTime(tsRaw)
  const { event_id, event_type, sequence_number } = body

  const problems: string[] = []
  if (typeof userId !== 'string' || userId.trim().length < 1 || userId.length > 100) problems.push('user_id')
  if (tsRaw !== undefined && tsRaw !== null && !ts) problems.push('timestamp')
  if ((body.date !== undefined || body.time !== undefined) && !dateTime && body.timestamp === undefined) problems.push('date_time')
  if (event_id !== undefined && event_id !== null && (typeof event_id !== 'string' || !UUID.test(event_id))) problems.push('event_id')
  if (event_type !== undefined && event_type !== null && event_type !== 'ENTRY' && event_type !== 'EXIT') problems.push('event_type')
  if (sequence_number !== undefined && sequence_number !== null && (!Number.isSafeInteger(sequence_number) || (sequence_number as number) < 1)) {
    problems.push('sequence_number')
  }
  if (problems.length) return json({ ok: false, error: 'invalid_fields', fields: problems }, 400)

  const { data, error } = await admin.rpc('process_attendance_event', {
    p_device_identifier: deviceId,
    p_credential_hash: await sha256Hex(secret),
    p_member_identifier: (userId as string).trim(),
    p_event_id: (event_id as string | undefined) ?? null,
    p_event_type: (event_type as 'ENTRY' | 'EXIT' | undefined) ?? null,
    p_sequence: (sequence_number as number | undefined) ?? null,
    p_device_ts: ts ? ts.toISOString() : null,
    p_payload_hash: await sha256Hex(raw),
  })

  if (error) {
    console.error('process_attendance_event failed', error.code) // no payloads, no secrets in logs
    return json({ ok: false, error: 'server_error' }, 500)
  }

  const result = data as {
    ok: boolean; code?: string; duplicate?: boolean; status?: string; reason?: string | null; event_type?: string; person?: string | null
  }
  if (!result.ok) {
    const map: Record<string, number> = { unauthorized: 401, device_inactive: 403, sequence_conflict: 409, bad_timestamp: 422 }
    return json({ ok: false, error: result.code }, map[result.code ?? ''] ?? 400)
  }
  // Everything that changed for this reader since its last call (status letters, names) and the multi-entry switch.
  const { data: sync } = await admin.rpc('device_changes', { p_device_identifier: deviceId, p_credential_hash: await sha256Hex(secret) })
  const changes = (sync as { ok?: boolean; multi?: number; changes?: unknown[]; removed?: unknown[] } | null) ?? {}
  return json({
    ok: true,
    multi: changes.multi ?? 1,
    changes: changes.changes ?? [],
    removed: changes.removed ?? [],
    duplicate: result.duplicate ?? false,
    status: result.status,
    reason: result.reason ?? null,
    event_type: result.event_type,
    person: result.person ?? null,
  })
})
