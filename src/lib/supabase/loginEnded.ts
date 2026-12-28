import { supabase } from './client'

export const LOGIN_ENDED = 'Your login ended. Sign in again.'

// In memory: the login page reads it after the redirect, and a fresh load of the app starts clean.
let asked = false
let ended = false

/** Call before a log out the person asked for, so the login page does not say their login ended. */
export const leaving = () => { asked = true }
/** On every SIGNED_OUT. One nobody here asked for was ended by the server. */
export const signedOut = () => {
  if (!asked) ended = true
  asked = false
}
export const markLoginEnded = () => { ended = true }
export const loginEnded = () => ended
export const clearLoginEnded = () => { ended = false; asked = false }

/** Log out on this device only. The default scope ends every device's session. */
export async function signOutHere() {
  leaving()
  await supabase.auth.signOut({ scope: 'local' })
}

/** True when a renewal was refused because the session is over. No answer, a rate limit or a server fault is not that. */
export function sessionGone(e: unknown) {
  const x = e as { name?: string; status?: number } | null | undefined
  if (!x || x.name === 'AuthRetryableFetchError') return false
  return x.name === 'AuthSessionMissingError' || x.status === 400 || x.status === 401 || x.status === 403
}
