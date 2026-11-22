// The fingerprint reader calls this when staff press REGISTER.
//
// Authenticated like the tap endpoint: headers x-device-id and x-device-secret.
//
//   GET  /functions/v1/hardware-enrollment
//   Every 200 reply also carries { multi: 1|0, changes:[{id,name,status:"a"|"b"|"f"|"e"}], removed:[ids] }:
//   what changed for this reader since its last call, and the owner's "more than one visit a day" switch.
//
//   GET  /functions/v1/hardware-enrollment
//        -> 200 { ok:true, id: 23, name: "Asha K", waiting: 2, recycled: false, next_id: 23, multi, changes, removed }
//           The next approved person (member or trainer) and the id given to them at approval (0 to 999). Asking again
//           before confirming returns the same person. id null means nobody is waiting. next_id = id (old firmware).
//           recycled true means the id belonged to a long-inactive member: delete that template first (always
//           delete the template at this id before enrolling).
//        -> 409 no_free_id: all ids are in use and nobody is inactive long enough to free one.
//
//   POST /functions/v1/hardware-enrollment      body: { "user_id": 23 }
//        "I enrolled a finger as ID 23".
//        -> 200 { ok:true, status: "ENROLLED" | "LINKED", linked: boolean }
//           LINKED: the person can tap in now. ENROLLED: linked automatically when their account is created.
//           404 not_reserved (that id was not handed out to this reader), 409 enrolled_on_other_device.
//        Sending the same id again is safe.
//
//   POST /functions/v1/hardware-enrollment      body: { "user_id": 23, "action": "cancel" }
//        Enrolling failed or was cancelled: the person goes to the end of the queue and keeps the id.
//        -> 200 { ok:true, status:"QUEUED" } | 404 not_claimed
//
//   401 bad credentials, 403 device disabled, 400 invalid body.
// No fingerprint data is ever sent: only the number the reader bound to the finger.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** What changed for this reader since its last call: { multi: 1|0, changes:[{id,name,status}], removed:[ids] }. */
async function sync(deviceId: string, credential: string) {
  const { data } = await admin.rpc('device_changes', { p_device_identifier: deviceId, p_credential_hash: credential })
  const d = (data as { multi?: number; changes?: unknown[]; removed?: unknown[] } | null) ?? {}
  return { multi: d.multi ?? 1, changes: d.changes ?? [], removed: d.removed ?? [] }
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

const STATUS: Record<string, number> = {
  unauthorized: 401,
  device_inactive: 403,
  not_reserved: 404,
  not_claimed: 404,
  enrolled_on_other_device: 409,
  no_free_id: 409,
}

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405)

  const deviceId = req.headers.get('x-device-id')?.trim()
  const secret = req.headers.get('x-device-secret')?.trim()
  if (!deviceId || !secret) return json({ ok: false, error: 'unauthorized' }, 401)
  const credential = await sha256Hex(secret)

  if (req.method === 'GET') {
    const { data, error } = await admin.rpc('claim_next_enrollment', { p_device_identifier: deviceId, p_credential_hash: credential })
    if (error) {
      console.error('claim_next_enrollment failed', error.code)
      return json({ ok: false, error: 'server_error' }, 500)
    }
    const r = data as { ok: boolean; code?: string; id?: number | null; name?: string | null; waiting?: number; recycled?: boolean }
    if (!r.ok) return json({ ok: false, error: r.code }, STATUS[r.code ?? ''] ?? 400)
    const id = r.id ?? null
    return json({ ok: true, id, name: r.name ?? null, waiting: r.waiting ?? 0, recycled: r.recycled ?? false, next_id: id, ...(await sync(deviceId, credential)) })
  }

  let idRaw: unknown
  let action: unknown
  try {
    const body = await req.json()
    idRaw = body?.user_id ?? body?.fingerprint_id
    action = body?.action
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400)
  }
  // "007" and 7 are the same id.
  const id = typeof idRaw === 'number' ? idRaw : typeof idRaw === 'string' && /^\d{1,15}$/.test(idRaw.trim()) ? Number(idRaw.trim()) : NaN
  if (!Number.isSafeInteger(id) || id < 0) return json({ ok: false, error: 'invalid_fields', fields: ['user_id'] }, 400)
  if (action !== undefined && action !== null && action !== 'cancel') return json({ ok: false, error: 'invalid_fields', fields: ['action'] }, 400)

  if (action === 'cancel') {
    if (id > 999) return json({ ok: false, error: 'not_claimed' }, 404)
    const { data, error } = await admin.rpc('release_enrollment_claim', {
      p_device_identifier: deviceId,
      p_credential_hash: credential,
      p_fingerprint_id: id,
    })
    if (error) {
      console.error('release_enrollment_claim failed', error.code)
      return json({ ok: false, error: 'server_error' }, 500)
    }
    const r = data as { ok: boolean; code?: string; status?: string }
    if (!r.ok) return json({ ok: false, error: r.code }, STATUS[r.code ?? ''] ?? 400)
    return json({ ok: true, status: r.status, ...(await sync(deviceId, credential)) })
  }

  const { data, error } = await admin.rpc('confirm_fingerprint_enrollment', {
    p_device_identifier: deviceId,
    p_credential_hash: credential,
    p_fingerprint_id: id,
  })
  if (error) {
    console.error('confirm_fingerprint_enrollment failed', error.code)
    return json({ ok: false, error: 'server_error' }, 500)
  }
  const r = data as { ok: boolean; code?: string; status?: string; linked?: boolean }
  if (!r.ok) return json({ ok: false, error: r.code }, STATUS[r.code ?? ''] ?? 400)
  return json({ ok: true, status: r.status, linked: r.linked ?? false, ...(await sync(deviceId, credential)) })
})
