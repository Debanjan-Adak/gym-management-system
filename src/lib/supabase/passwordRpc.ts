import { supabase } from './client'

async function ask(fn: 'old_password_hint' | 'my_password_is_temporary', args?: { p_email: string; p_password: string }): Promise<unknown> {
  try {
    // Short: neither answer is worth holding a login up for.
    const { data, error } = await supabase.rpc(fn, args).abortSignal(AbortSignal.timeout(5000))
    return error ? null : data
  } catch {
    return null
  }
}

export type ChangedBy = 'RECEPTIONIST' | 'OWNER'

/** Answers only when `password` is the person's previous one, which staff replaced. */
export async function oldPasswordHint(email: string, password: string): Promise<ChangedBy | null> {
  const by = await ask('old_password_hint', { p_email: email, p_password: password })
  return by === 'RECEPTIONIST' || by === 'OWNER' ? by : null
}

export const passwordIsTemporary = async () => (await ask('my_password_is_temporary')) === true

export function wrongPasswordText(by: ChangedBy | null) {
  if (!by) return 'Email or password is incorrect.'
  return `${by === 'OWNER' ? 'The owner' : 'Reception'} changed your password. Use the new one they gave you.`
}

// The password just typed on the login page, so a temporary one is not asked for twice. Memory only.
let typed = ''
export const rememberTyped = (password: string) => { typed = password }
export const typedPassword = () => typed
