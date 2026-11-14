// The fingerprint reader calls this while enrolling a new member's finger.
//
// Authenticated like the tap endpoint: headers x-device-id and x-device-secret.
//
//   GET  /functions/v1/hardware-enrollment
//        -> { ok:true, next_id: 23 | null, waiting: 2 }
//        The next reserved fingerprint ID whose finger has not been enrolled yet (lowest first).
//        null means nobody is waiting.
//
//   POST /functions/v1/hardware-enrollment      body: { "user_id": "23" }
//        Tells the server "I enrolled a finger as ID 23". The ID must have been reserved by a registration form.
//        -> 200 { ok:true, status: "ENROLLED" | "LINKED", linked: boolean }
//           404 not_reserved (the ID was never handed out), 409 enrolled_on_other_device,
//           401 bad credentials, 403 device disabled, 400 invalid body.
//        Sending the same ID again is safe. When the member's account already exists, the fingerprint is linked
//        to them right away; otherwise it is linked automatically when staff create the account.
//
// No fingerprint data is ever sent: only the number the reader bound to the finger.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

const STATUS: Record<string, number> = {
  unauthorized: 401,
  device_inactive: 403,
  not_reserved: 404,
  enrolled_on_other_device: 409,
}

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405)

  const deviceId = req.headers.get('x-device-id')?.trim()
  const secret = req.headers.get('x-device-secret')?.trim()
  if (!deviceId || !secret) return json({ ok: false, error: 'unauthorized' }, 401)
  const credential = await sha256Hex(secret)

  if (req.method === 'GET') {
    const { data, error } = await admin.rpc('next_fingerprint_enrollment', { p_device_identifier: deviceId, p_credential_hash: credential })
    if (error) {
      console.error('next_fingerprint_enrollment failed', error.code)
      return json({ ok: false, error: 'server_error' }, 500)
    }
    const r = data as { ok: boolean; code?: string; next_id?: number | null; waiting?: number }
    if (!r.ok) return json({ ok: false, error: r.code }, STATUS[r.code ?? ''] ?? 400)
    return json({ ok: true, next_id: r.next_id ?? null, waiting: r.waiting ?? 0 })
  }

  let idRaw: unknown
  try {
    const body = await req.json()
    idRaw = body?.user_id ?? body?.fingerprint_id
  } catch {
    return json({ ok: false, error: 'invalid_json' }, 400)
  }
  const id = typeof idRaw === 'number' ? idRaw : typeof idRaw === 'string' && /^\d{1,15}$/.test(idRaw.trim()) ? Number(idRaw.trim()) : NaN
  if (!Number.isSafeInteger(id) || id < 1) return json({ ok: false, error: 'invalid_fields', fields: ['user_id'] }, 400)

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
  return json({ ok: true, status: r.status, linked: r.linked ?? false })
})
