// Full member list for the fingerprint reader. The reader calls this at boot and every 10 minutes.
//
//   GET /functions/v1/hardware-members      headers x-device-id / x-device-secret
//   200 { ok:true, generated_at, enforce_membership_expiry, count,
//         members: [ { id: 7, name: "Asha K", status: "ACTIVE"|"TRAINER"|"FROZEN"|"EXPIRED"|"BLOCKED", access: true } ],
//         remove:  [ 12, 40 ] }
//   401 bad credentials | 403 device disabled | 405 wrong method | 500 server error
//
// name is at most 24 characters. No phone, no email. "access" says whether the door should open for that id today.
// "remove" lists ids that were unlinked on this device and not given to anyone else: the reader may delete those
// templates. Never delete a template because its id is missing from "members", and never delete anything when this
// request fails.

import { createClient } from 'jsr:@supabase/supabase-js@2.119.0'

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
  if (req.method !== 'GET') return json({ ok: false, error: 'method_not_allowed' }, 405)
  const deviceId = req.headers.get('x-device-id')?.trim()
  const secret = req.headers.get('x-device-secret')?.trim()
  if (!deviceId || !secret) return json({ ok: false, error: 'unauthorized' }, 401)

  const { data, error } = await admin.rpc('device_member_list', {
    p_device_identifier: deviceId,
    p_credential_hash: await sha256Hex(secret),
  })
  if (error) {
    console.error('device_member_list failed', error.code)
    return json({ ok: false, error: 'server_error' }, 500)
  }
  const result = data as { ok: boolean; code?: string }
  if (!result.ok) return json({ ok: false, error: result.code }, result.code === 'device_inactive' ? 403 : 401)
  return json(result)
})
