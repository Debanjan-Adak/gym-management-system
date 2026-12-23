type Tap = { device_member_identifier: string; member_email?: string | null; device_timestamp: string; processing_status: string; rejection_reason: string | null }

/** Refusals the desk can sort out. A second tap, or an exit without an entry, needs nobody. */
export const DOOR_REASON: Record<string, string> = {
  membership_expired: 'Plan has ended',
  membership_frozen: 'Plan is frozen',
  not_an_active_member_or_trainer: 'Not an active member',
  unknown_member_identifier: 'Not linked',
  yoga_weekends_only: 'Yoga plan, weekends only',
  no_yoga_class_left: 'No free yoga class left',
  already_visited_today: 'Already came in today',
}

/** Who the door turned away and has not let in since, the latest first. One row for each person, whichever finger they used. */
export function refusedNow<T extends Tap>(taps: T[]): T[] {
  const latest = new Map<string, T>()
  for (const t of [...taps].sort((a, b) => Date.parse(b.device_timestamp) - Date.parse(a.device_timestamp))) {
    const matters = t.processing_status === 'PROCESSED' || (t.processing_status === 'REJECTED' && DOOR_REASON[t.rejection_reason ?? ''])
    const who = t.member_email ?? t.device_member_identifier
    if (matters && !latest.has(who)) latest.set(who, t)
  }
  return [...latest.values()].filter((t) => t.processing_status === 'REJECTED')
}
