import { appUrl } from '@/lib/app-url'
import { supabase } from '@/lib/supabase/client'


export type ResetResult = 'sent' | 'rate_limited' | 'failed' | 'disabled'

/** Password emails are off unless the build sets VITE_SEND_EMAILS=true (all backend email is switched off for now). */
export const RESET_EMAILS_ON = import.meta.env.VITE_SEND_EMAILS === 'true'

/**
 * Sends a password reset email. Supabase answers the same way whether or not the email has an account,
 * so reporting 'sent' does not reveal anything. Rate limits are reported so people are not left waiting.
 */
export async function requestPasswordReset(email: string): Promise<ResetResult> {
  if (!RESET_EMAILS_ON) return 'disabled'
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${appUrl}/reset-password` })
  if (!error) return 'sent'
  if (error.status === 429 || error.code === 'over_email_send_rate_limit') return 'rate_limited'
  return 'failed'
}

export const RESET_MESSAGES: Record<Exclude<ResetResult, 'sent'>, string> = {
  rate_limited: 'Too many requests. Wait a few minutes and try again.',
  failed: "Couldn't send the email. Try again.",
  disabled: 'Password reset emails are turned off. Ask the front desk.',
}
