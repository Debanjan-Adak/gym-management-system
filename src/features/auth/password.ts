import { supabase } from '@/lib/supabase/client'

// Base URL used inside emailed links. Set VITE_APP_URL when testing from a phone or in production;
// it must also be allow-listed in Supabase Auth > URL Configuration. Defaults to the current origin.
const appUrl = (import.meta.env.VITE_APP_URL || window.location.origin).replace(/\/$/, '')

export type ResetResult = 'sent' | 'rate_limited' | 'failed'

/**
 * Sends a password reset email. Supabase answers the same way whether or not the email has an account,
 * so reporting 'sent' does not reveal anything. Rate limits are reported so people are not left waiting.
 */
export async function requestPasswordReset(email: string): Promise<ResetResult> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${appUrl}/reset-password` })
  if (!error) return 'sent'
  if (error.status === 429 || error.code === 'over_email_send_rate_limit') return 'rate_limited'
  return 'failed'
}

export const RESET_MESSAGES: Record<Exclude<ResetResult, 'sent'>, string> = {
  rate_limited: 'Too many requests. Wait a few minutes before asking for another email.',
  failed: "Couldn't send the email. Please try again.",
}
