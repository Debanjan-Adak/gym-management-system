// The new-member form calls this when it opens, to get the fingerprint ID for this registration.
//
//   POST /functions/v1/registration-fingerprint     body: { "token": "<invitation token>" }
//   200 { success: true, data: { fingerprint_id, status } }     404 invalid or expired invitation
//
// The ID comes from a database sequence, so two people registering at the same time never get the same number,
// and a number is never reused, even if the registration is never approved. Calling this again with the same
// token returns the same ID (a refresh of the form does not use up a new number).
// The invitation token is the only credential: the browser sends it, the server hashes it.

import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'content-type': 'application/json' } })

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ success: false, error: 'Method not allowed' }, 405)

  let token = ''
  try {
    const body = await req.json()
    token = String(body?.token ?? '').trim()
  } catch {
    return json({ success: false, error: 'Invalid request' }, 400)
  }
  if (!/^[a-f0-9]{64}$/i.test(token)) return json({ success: false, error: 'Invalid or expired invitation' }, 404)

  const { data, error } = await admin.rpc('reserve_fingerprint_id', { p_token_hash: await sha256Hex(token.toLowerCase()) })
  if (error) {
    console.error('reserve_fingerprint_id failed', error.code)
    return json({ success: false, error: 'Unable to get a fingerprint ID' }, 500)
  }

  const result = data as { ok: boolean; fingerprint_id?: number; status?: string }
  if (!result.ok) return json({ success: false, error: 'Invalid or expired invitation' }, 404)
  return json({ success: true, data: { fingerprint_id: result.fingerprint_id, status: result.status } })
})
