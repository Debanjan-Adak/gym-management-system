import { plain } from '../plain-error'
import { UNAVAILABLE } from '../trouble'
import { keptSession, supabase } from './client'
import { LOGIN_ENDED, markLoginEnded, sessionGone } from './loginEnded'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

type Options = { method?: 'GET' | 'POST'; body?: unknown; query?: Record<string, string>; asUser?: boolean }

/**
 * Calls a Supabase Edge Function. Public forms send the publishable key; staff screens send the signed-in
 * user's session so the function can check their role. The function decides what is allowed; this is only transport.
 */
export async function callFunction<T = unknown>(name: string, { method = 'POST', body, query, asUser = false }: Options = {}) {
  const qs = query ? `?${new URLSearchParams(query)}` : ''
  const fail = (status: number, error: string) => ({ status, data: { success: false, error } as T })
  const noAnswer = () => fail(0, navigator.onLine === false ? 'No connection' : UNAVAILABLE)
  const send = async (token: string) => {
    try {
      const res = await fetch(`${url}/functions/v1/${name}${qs}`, {
        method,
        headers: { apikey: key, Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      if (res.status >= 500) return fail(res.status, UNAVAILABLE)
      const data = await res.json().catch(() => ({}))
      if (data.error) data.error = plain(data.error, 'Something went wrong. Try again.')
      return { status: res.status, data: data as T }
    } catch {
      return noAnswer()
    }
  }

  if (!asUser) return send(key)
  const { data } = await supabase.auth.getSession()
  // No session but a kept login: offline with an expired token, not logged out.
  if (!data.session) return keptSession() ? noAnswer() : fail(401, LOGIN_ENDED)
  const first = await send(data.session.access_token)
  if (first.status !== 401) return first
  // The session may have ended elsewhere, or the token is stale: renew once and ask once more.
  const renewed = await supabase.auth.refreshSession()
  if (renewed.data.session) return send(renewed.data.session.access_token)
  if (!sessionGone(renewed.error)) return noAnswer()
  markLoginEnded()
  await supabase.auth.signOut({ scope: 'local' })
  return fail(401, LOGIN_ENDED)
}
