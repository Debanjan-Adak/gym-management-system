// The fingerprint reader calls this when staff press REGISTER.
//
// Authenticated like the tap endpoint: headers x-device-id and x-device-secret.
//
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
//        -> 200 { ok:true, status: "ENROLLED" | "LINKED", linked: boolean, reason: string | null }
//           The person's login is created here from their own registration form (if it does not exist yet), the finger
//           is linked and they leave the queue: LINKED, they can tap in now. LINKED is sent only after the link row is
//           read back. Otherwise ENROLLED with a reason: "email_in_use" (that email's login belongs to another
//           registration), "account_failed" (creating the login failed), "not_linked", "not_ready".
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

/** Create the login for an approved registration (same steps as registration-provision): reuse an existing login for
 *  the email, give the member/trainer role, send the set-password email (a failed email does not fail the account).
 *  Marking the request COMPLETED fires the database trigger that links the finger and deletes the queue row.
 *  Returns null on success, or why it failed. An email whose login already belongs to another registration fails
 *  with 'email_in_use' (each login can belong to one registration only). */
async function provision(requestId: string): Promise<string | null> {
  try {
    const { data: rr, error: readError } = await admin.from('registration_requests')
      .select('id, status, registration_type, full_name, email, phone, provisioning_status, auth_user_id, reviewed_by')
      .eq('id', requestId).maybeSingle()
    if (readError) throw readError
    if (!rr || rr.status !== 'APPROVED' || !rr.email) return 'not_ready'
    if (rr.provisioning_status === 'COMPLETED') return null
    const { error: claimError } = await admin.from('registration_requests').update({ provisioning_status: 'IN_PROGRESS' })
      .eq('id', requestId).in('provisioning_status', ['NOT_STARTED', 'FAILED'])
    if (claimError) throw claimError
    let uid: string | null = rr.auth_user_id
    if (!uid) {
      const { data: found, error: findError } = await admin.rpc('service_auth_user_by_email', { p_email: rr.email })
      if (findError) throw findError
      uid = (found as string | null) ?? null
      if (uid) {
        const { data: other, error: otherError } = await admin.from('registration_requests').select('id')
          .eq('auth_user_id', uid).neq('id', requestId).limit(1)
        if (otherError) throw otherError
        // A staff login is never reused for a sign-up, whoever typed its email.
        const { data: staff, error: staffError } = await admin.from('user_roles').select('role').eq('user_id', uid).in('role', ['OWNER', 'RECEPTIONIST', 'TRAINER']).limit(1)
        if (staffError) throw staffError
        if (other.length || staff.length) {
          await admin.from('registration_requests').update({ provisioning_status: 'FAILED' }).eq('id', requestId).eq('provisioning_status', 'IN_PROGRESS')
          return 'email_in_use'
        }
      }
    }
    if (!uid) {
      const { data: created, error } = await admin.auth.admin.createUser({
        email: rr.email, email_confirm: true, user_metadata: { full_name: rr.full_name, phone: rr.phone },
      })
      if (error || !created.user) throw error ?? new Error('no user')
      uid = created.user.id
    }
    const { error: saveUserError } = await admin.from('registration_requests').update({ auth_user_id: uid }).eq('id', requestId)
    if (saveUserError) throw saveUserError
    const { data: role, error: roleReadError } = await admin.from('user_roles').select('id').eq('user_id', uid).eq('role', rr.registration_type).maybeSingle()
    if (roleReadError) throw roleReadError
    if (!role) {
      const { error } = await admin.from('user_roles').insert({ user_id: uid, role: rr.registration_type, status: 'ACTIVE', assigned_by: rr.reviewed_by })
      if (error) throw error
    }
    // All backend email is off unless the Edge Function secret SEND_PASSWORD_EMAIL is "true".
    if (Deno.env.get('SEND_PASSWORD_EMAIL') === 'true') {
      const redirectTo = Deno.env.get('PASSWORD_SETUP_REDIRECT_URL')
      const { error: mailError } = await admin.auth.resetPasswordForEmail(rr.email, redirectTo ? { redirectTo } : undefined)
      if (mailError) console.error('password email failed', mailError.status) // not fatal: they can use Forgot password
    }
    const { data: done, error: doneError } = await admin.from('registration_requests').update({ provisioning_status: 'COMPLETED' })
      .eq('id', requestId).eq('auth_user_id', uid).select('id')
    if (doneError) throw doneError
    if (!done.length) throw new Error('request not marked completed')
    return null
  } catch (e) {
    console.error('provision at enrollment failed', (e as { code?: string })?.code ?? 'error')
    await admin.from('registration_requests').update({ provisioning_status: 'FAILED' }).eq('id', requestId).eq('provisioning_status', 'IN_PROGRESS')
    return 'account_failed'
  }
}

/** True only when this reader really has an active link for the id: the reply never says LINKED without it. */
async function isLinked(deviceId: string, id: number): Promise<boolean> {
  const { data: dev } = await admin.from('devices').select('id').eq('device_identifier', deviceId).maybeSingle()
  if (!dev) return false
  const { data } = await admin.from('member_device_mappings').select('id')
    .eq('device_id', dev.id).eq('device_member_identifier', String(id)).eq('is_active', true).limit(1)
  return (data?.length ?? 0) > 0
}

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
  const r = data as { ok: boolean; code?: string; status?: string; linked?: boolean; registration_request_id?: string | null }
  if (!r.ok) return json({ ok: false, error: r.code }, STATUS[r.code ?? ''] ?? 400)
  // Finger saved but no account yet: create it now from the member's own form, which links the finger and removes
  // them from the queue. A failure here leaves them ENROLLED; staff can still finish it from Registrations.
  let status = r.status, linked = r.linked ?? false, reason: string | null = null
  if (!linked && r.registration_request_id) {
    reason = await provision(r.registration_request_id)
    if (!reason) {
      linked = await isLinked(deviceId, id)
      if (linked) status = 'LINKED'
      else reason = 'not_linked'
    }
  }
  return json({ ok: true, status, linked, reason, ...(await sync(deviceId, credential)) })
})
