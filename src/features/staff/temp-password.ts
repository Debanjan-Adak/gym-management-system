import { callFunction } from '@/lib/supabase/functions'

type Reply = { success?: boolean; password?: string; error?: string }

/** A new temporary password for someone who cannot sign in. The server checks who may, and logs it. */
export async function setTempPassword(userId: string) {
  const { data } = await callFunction<Reply>('staff-set-password', { body: { user_id: userId }, asUser: true })
  return data.success && data.password ? { password: data.password } : { error: data.error ?? 'Couldn’t set a password. Try again.' }
}
