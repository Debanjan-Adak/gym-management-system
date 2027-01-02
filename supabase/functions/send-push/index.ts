// Sends the queued phone notifications. Called every minute by pg_cron through pg_net, only when something is due.
// Deploy with --no-verify-jwt: it is not a person calling, it proves itself with the shared secret.
// Secrets: PUSH_SEND_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT (optional).
import { createClient } from 'jsr:@supabase/supabase-js@2.119.0'
import webpush from 'npm:web-push@3.6.7'
import { handle, type Built, type Row, type Subscription } from './handler.ts'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

function build(to: Subscription, payload: string, ttl: number): Built {
  const { endpoint, method, headers, body } = webpush.generateRequestDetails(to, payload, {
    TTL: ttl,
    contentEncoding: 'aes128gcm',
    vapidDetails: {
      subject: Deno.env.get('VAPID_SUBJECT') ?? 'https://markr-taupe.vercel.app',
      publicKey: Deno.env.get('VAPID_PUBLIC_KEY')!,
      privateKey: Deno.env.get('VAPID_PRIVATE_KEY')!,
    },
  })
  const h = { ...(headers as Record<string, string | number>) }
  delete h['Content-Length'] // fetch sets it
  return { endpoint, method, headers: h as Record<string, string>, body: body as unknown as BodyInit }
}

Deno.serve((req) => handle(req, {
  secret: Deno.env.get('PUSH_SEND_SECRET'),
  claim: async () => {
    const { data, error } = await admin.rpc('push_claim', { p_limit: 50 })
    if (error) throw new Error(error.code)
    return data as Row[]
  },
  done: async (id, sent, gone) => {
    const { error } = await admin.rpc('push_done', { p_id: id, p_sent: sent, p_gone: gone })
    if (error) console.error('push_done failed', error.code)
  },
  build,
  fetch,
}))
