// Which cards the trainer's Home shows, in what order, and whether they move by themselves. Pure, so it can be tested.

export type TrainerSlide = 'session' | 'closed' | 'mark' | 'disputed' | 'chat' | 'client' | 'draft'

/** The owner's limit, the same as on the member's Home. What matters least gives way. */
const MOST = 4

export function trainerSlides(v: {
  /** A session going on, one still to come today, one on a later day, or nothing booked. */
  session: 'now' | 'today' | 'later' | null
  /** The gym is closed today, or for a holiday within the week. */
  closed: 'today' | 'soon' | null
  /** Past sessions not marked done or no show. */
  toMark: boolean
  /** A client said a workout from the last week was not right. */
  disputed: boolean
  unread: boolean
  /** A client whose plan ends this week, or who has stopped coming. */
  client: boolean
  drafts: boolean
  reducedMotion: boolean
}): { slides: TrainerSlide[]; auto: boolean } {
  const soon = v.session === 'now' || v.session === 'today'
  const order: [TrainerSlide, boolean][] = [
    ['closed', v.closed === 'today' && v.session !== 'now'],
    ['session', soon],
    ['closed', v.closed === 'today' && v.session === 'now'],
    ['disputed', v.disputed],
    ['chat', v.unread],
    ['mark', v.toMark],
    ['closed', v.closed === 'soon'],
    ['client', v.client],
    // The next session on a later day, or the way to book one.
    ['session', !soon],
    ['draft', v.drafts],
  ]
  const slides = order.filter(([, show]) => show).map(([slide]) => slide).slice(0, MOST)
  return { slides, auto: slides.length > 1 && v.session !== 'now' && v.closed !== 'today' && !v.reducedMotion }
}

type Client = { member_user_id: string; sub_status: string | null; sub_end: string | null; last_visit: string | null }
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/** The one client to look at first: the plan that ends soonest within a week, otherwise the longest away, ten days or more.
 *  `dayOf` turns a moment into its India date. */
export function clientToCheck<T extends Client>(clients: T[], today: string, dayOf: (at: string) => string): { client: T; why: 'ending' | 'away'; days: number } | null {
  const active = clients.filter((c) => c.sub_status === 'ACTIVE')
  const ending = active.flatMap((c) => (c.sub_end ? [{ client: c, why: 'ending' as const, days: days(today, c.sub_end) }] : [])).filter((c) => c.days >= 0 && c.days <= 7)
  if (ending.length) return ending.sort((a, b) => a.days - b.days)[0]
  const away = active.flatMap((c) => (c.last_visit ? [{ client: c, why: 'away' as const, days: days(dayOf(c.last_visit), today) }] : [])).filter((c) => c.days >= 10)
  return away.sort((a, b) => b.days - a.days)[0] ?? null
}
