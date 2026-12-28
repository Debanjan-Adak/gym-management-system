/** days_left is end date minus today (India), so 0 is today. */
export const endsIn = (days: number) => (days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days} days`)

export const endingSoon = <T extends { member_class: string; days_left: number }>(list: T[]) =>
  list.filter((m) => m.member_class === 'ACTIVE' && m.days_left !== null && m.days_left >= 0 && m.days_left <= 15).sort((a, b) => a.days_left - b.days_left)
