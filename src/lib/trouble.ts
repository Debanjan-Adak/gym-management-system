import { isNetworkError } from './offline/network'

/** 'offline': this phone has no connection. 'unavailable': the server could not be reached or failed (5xx). 'other': it answered. */
export type Trouble = 'offline' | 'unavailable' | 'other'

export const UNAVAILABLE_TITLE = 'Currently unavailable'
/** For places that only take one string. Screens use the Unavailable component. */
export const UNAVAILABLE = `${UNAVAILABLE_TITLE}. Your records are safe. Try again.`

const online = () => typeof navigator === 'undefined' || navigator.onLine !== false

export function troubleOf(e: unknown, connected = online()): Trouble {
  if (!e) return 'other'
  const x = e as { status?: number; statusCode?: string; context?: { status?: number }; code?: string; name?: string; message?: string }
  const status = x.status ?? x.context?.status ?? Number(x.statusCode)
  // HTTP_5xx is tagServerFault's; the rest are PostgREST and Postgres saying the database cannot be reached.
  if (status >= 500 || /^(HTTP_5|PGRST00[0-3]$|08|53|57P)/.test(x.code ?? '') || x.message?.startsWith(UNAVAILABLE_TITLE)) {
    return connected ? 'unavailable' : 'offline'
  }
  if (isNetworkError(e) || x.name === 'AuthRetryableFetchError') return connected ? 'unavailable' : 'offline'
  return 'other'
}

/** A table or RPC error keeps no HTTP status, so a 5xx puts it in the error's code. Used by the client's fetch. */
export async function tagServerFault(res: Response) {
  if (res.status < 500) return res
  const body = (await res.clone().json().catch(() => null)) as object | null
  return new Response(JSON.stringify({ message: 'Server error', ...body, code: `HTTP_${res.status}` }), {
    status: res.status,
    statusText: res.statusText,
    headers: { 'content-type': 'application/json' },
  })
}
