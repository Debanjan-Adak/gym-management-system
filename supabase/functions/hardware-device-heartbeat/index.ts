// Device heartbeat: tells the system the device is alive. POST with the same two headers as the events
// function and an empty or any JSON body.
//   POST /functions/v1/hardware-device-heartbeat   x-device-id / x-device-secret
//   200 {ok:true, multi, changes:[{id,name,status}], removed:[ids]} | 401 bad credentials | 403 device disabled | 500 server error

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
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405)
  const deviceId = req.headers.get('x-device-id')?.trim()
  const secret = req.headers.get('x-device-secret')?.trim()
  if (!deviceId || !secret) return json({ ok: false, error: 'unauthorized' }, 401)

  const { data, error } = await admin.rpc('device_heartbeat', {
    p_device_identifier: deviceId,
    p_credential_hash: await sha256Hex(secret),
  })
  if (error) {
    console.error('device_heartbeat failed', error.code)
    return json({ ok: false, error: 'server_error' }, 500)
  }
  const result = data as { ok: boolean; code?: string }
  if (!result.ok) return json({ ok: false, error: result.code }, result.code === 'device_inactive' ? 403 : 401)
  // Like every reader reply: ids whose status (a/b/f/e) or name changed since this reader's last call.
  const { data: sync } = await admin.rpc('device_changes', { p_device_identifier: deviceId, p_credential_hash: await sha256Hex(secret) })
  const d = (sync as { multi?: number; changes?: unknown[]; removed?: unknown[] } | null) ?? {}
  return json({ ok: true, multi: d.multi ?? 1, changes: d.changes ?? [], removed: d.removed ?? [] })
})
