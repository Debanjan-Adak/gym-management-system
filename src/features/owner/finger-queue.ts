/** Waiting is a finger not yet saved; saved ones still miss something. A linked one is finished and in neither. */
export function splitQueue<T extends { status: string }>(rows: readonly T[]) {
  return {
    waiting: rows.filter((r) => r.status === 'QUEUED' || r.status === 'CLAIMED'),
    saved: rows.filter((r) => r.status === 'ENROLLED'),
  }
}

/** A saved finger with no account needs one made. With an account, the reader links it at its next sync: no button. */
export const savedNeed = (r: { member_user_id: string | null }): { word: string; action?: string } =>
  r.member_user_id ? { word: 'Link' } : { word: 'Account', action: 'Make account' }

/** The database sends plain sentences for the cases staff can fix (id taken, already in the queue). */
export function serverMessage(error: unknown, fallback: string) {
  const { code, message } = (error ?? {}) as { code?: string; message?: string }
  // Only the codes our database functions raise with a sentence; a constraint of the database's own says "violates".
  return ['22023', '23505', 'P0001', 'P0002'].includes(code ?? '') && message && !/violates/i.test(message) ? message : fallback
}
