// Kept for older copies of the registration form. The fingerprint ID is no longer reserved when the form opens:
// after the front desk approves the form, the person joins the fingerprint queue and the reader gives them an ID
// when staff press REGISTER (see hardware-enrollment).
//
//   POST /functions/v1/registration-fingerprint     body: { "token": "<invitation token>" }
//   200 { success: true, data: { fingerprint_id: null, status: "ASSIGNED_AT_DEVICE" } }     404 badly formed token

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'content-type': 'application/json' } })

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

  return json({ success: true, data: { fingerprint_id: null, status: 'ASSIGNED_AT_DEVICE' } })
})
