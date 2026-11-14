import { supabase } from './client'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

type Options = { method?: 'GET' | 'POST'; body?: unknown; query?: Record<string, string>; asUser?: boolean }

/**
 * Calls a Supabase Edge Function. Public forms send the publishable key; staff screens send the signed-in
 * user's session so the function can check their role. The function decides what is allowed; this is only transport.
 */
export async function callFunction<T = unknown>(name: string, { method = 'POST', body, query, asUser = false }: Options = {}) {
  let token = key
  if (asUser) {
    const { data } = await supabase.auth.getSession()
    if (!data.session) return { status: 401, data: { success: false, error: 'Not signed in' } as T }
    token = data.session.access_token
  }
  const qs = query ? `?${new URLSearchParams(query)}` : ''
  try {
    const res = await fetch(`${url}/functions/v1/${name}${qs}`, {
      method,
      headers: { apikey: key, Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    return { status: res.status, data: (await res.json().catch(() => ({}))) as T }
  } catch {
    return { status: 0, data: { success: false, error: 'No connection' } as T }
  }
}
