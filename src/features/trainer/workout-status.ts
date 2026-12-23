import type { Tone } from '@/components/shared/styles'

/** The tag on a workout: still a draft, sent, or what the client answered. */
export function workoutStatus(w: { status: string; workout_confirmations: { response: string }[] }): { label: string; tone: Tone } {
  if (w.status === 'DRAFT') return { label: 'Draft', tone: 'neutral' }
  const r = w.workout_confirmations[0]?.response
  return r === 'CONFIRMED' ? { label: 'Confirmed', tone: 'good' } : r === 'DISPUTED' ? { label: 'Disputed', tone: 'warn' } : { label: 'Sent', tone: 'info' }
}
