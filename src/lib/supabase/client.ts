import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY (see .env.example)')
}

// Publishable key only. The service-role key must never be used in the browser.
// A request that hangs (a phone drifting between wifi and mobile data) fails after 45 seconds instead of spinning forever.
const withTimeout: typeof fetch = (input, init) => {
  const timeout = AbortSignal.timeout(45_000)
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
  return fetch(input, { ...init, signal })
}

export const supabase = createClient<Database>(url, key, {
  global: { fetch: withTimeout },
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
})
