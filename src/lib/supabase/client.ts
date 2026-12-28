import { createClient, type Session } from '@supabase/supabase-js'
import { tagServerFault } from '../trouble'
import type { Database } from './database.types'
import { linkVerdict } from './linkSession'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY (see .env.example)')
}

/** The login kept on this device. Offline with an expired token supabase answers "no session" but keeps it here; a login
 *  that was revoked or logged out it removes. */
export function keptSession(): Session | null {
  try {
    const kept = JSON.parse(localStorage.getItem((supabase.auth as unknown as { storageKey: string }).storageKey)!)
    return kept?.refresh_token && kept.user ? kept : null
  } catch {
    return null
  }
}

/** A password link for somebody else was opened while logged in here: it was not used. */
export let otherPersonsLink = false

// The library reads the address while the client is still being made, so the stored login is looked up by its own name.
const STORAGE_KEY = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`
const takeLink = (at: URL, params: Record<string, string>) => {
  let kept: string | null = null
  try { kept = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')?.user?.id ?? null } catch { /* unreadable: nobody is logged in */ }
  const verdict = linkVerdict(at, params, kept)
  otherPersonsLink ||= verdict === 'other-person'
  return verdict === 'take'
}

// Publishable key only. The service-role key must never be used in the browser.
// A request that hangs (a phone drifting between wifi and mobile data) fails after 45 seconds instead of spinning forever.
const withTimeout: typeof fetch = (input, init) => {
  // Logged in, but the token could not be renewed: the library would ask as a stranger, and the empty answer would replace
  // good results. Treated as no connection.
  const as = new Headers(init?.headers).get('Authorization')
  if ((!as || as === `Bearer ${key}`) && !String(input).includes('/auth/v1/') && keptSession()) return Promise.reject(new TypeError('Failed to fetch'))
  const timeout = AbortSignal.timeout(45_000)
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
  const answer = fetch(input, { ...init, signal })
  return String(input).includes('/rest/v1/') ? answer.then(tagServerFault) : answer
}

export const supabase = createClient<Database>(url, key, {
  global: { fetch: withTimeout },
  // The library's own three retries held a failure back for seven seconds. TanStack Query already asks once more.
  db: { retry: false },
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: takeLink },
})
