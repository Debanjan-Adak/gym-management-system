/** The server's sentences that only a programmer can use: permissions, formats, codes. Everything else it says was written for
 *  the person reading it ("That is more than what is left to pay"). */
const TECHNICAL = /\b(key|path|array|provision\w*|permissions?|authentication|authorized|session|method|request|grain|unknown|identifier|data)\b|^[A-Z_]+$|must be (approve|FIXED)|not set up|_|^failed$/i

/** What a person may read of a failure: the server's own words when they help, else `fallback`. */
export const plain = (message: string | null | undefined, fallback: string) => (message && !TECHNICAL.test(message) ? message : fallback)

/** Why a new password was not taken, in our words. */
export function passwordProblem(error: { code?: string; message: string }) {
  if (error.code === 'weak_password') return 'Too easy to guess. Use 12 or more characters with a mix of letters, numbers and symbols.'
  if (error.code === 'same_password') return 'That is your password already. Choose a new one.'
  if (/current password/i.test(error.message)) return 'The current password is not right.'
  if (error.code?.startsWith('over_')) return 'Too many tries. Wait a few minutes and try again.'
  return 'Couldn’t save your password. Try again.'
}
