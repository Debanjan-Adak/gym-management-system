import { addDays } from '../owner/ist'

// Which slides the Home top card shows, in what order, and whether it moves by itself. Pure, so it can be tested.

export type Slide = 'rank' | 'today' | 'closed' | 'membership' | 'health' | 'food' | 'record' | 'weight' | 'post'

/** The owner's limit. The order below is by how much a card matters now, so what matters least gives way. */
const MOST = 4

export function homeSlides(v: {
  /** in the gym now, a trainer session still to come today, or today's visit finished. */
  today: 'in' | 'session' | 'done' | null
  /** The gym is closed today, or for a holiday within the week. */
  closed: 'today' | 'soon' | null
  hasMembership: boolean
  /** Expiring, expired or awaiting payment. */
  urgent: boolean
  /** The health form is not filled in. */
  needsHealth: boolean
  /** A calorie goal that today's food has not reached. */
  hasFoodGoal: boolean
  /** Everyone but yoga-only members. */
  hasRecord: boolean
  /** A goal weight that is not reached. */
  hasWeightGoal: boolean
  hasPost: boolean
  /** That post is from the last two days. */
  newPost: boolean
  reducedMotion: boolean
}): { slides: Slide[]; auto: boolean } {
  // One goal at a time: calories until today's are eaten, then the record, then the weight.
  const goal = v.hasFoodGoal ? 'food' : v.hasRecord ? 'record' : 'weight'
  const order: [Slide, boolean][] = [
    ['today', v.today === 'in'],
    ['closed', v.closed === 'today'],
    ['membership', v.hasMembership && v.urgent],
    ['today', v.today === 'session' || v.today === 'done'],
    // Always there (owner, 1 Jan 2027). At most three cards can come before it, so the limit never drops it.
    ['rank', true],
    ['closed', v.closed === 'soon'],
    ['health', v.needsHealth],
    ['post', v.hasPost && v.newPost],
    ['membership', v.hasMembership && !v.urgent],
    [goal, v.hasFoodGoal || v.hasRecord || v.hasWeightGoal],
    ['post', v.hasPost && !v.newPost],
  ]
  const slides = order.filter(([, show]) => show).map(([slide]) => slide).slice(0, MOST)
  const stays = v.today === 'in' || v.closed === 'today' || v.urgent
  return { slides, auto: slides.length > 1 && !stays && !v.reducedMotion }
}

/** The closed days to tell members about: a run that starts today or within the week, and the day the gym opens again.
 *  `weekly` says whether a date is a weekly closed day; that is only worth a card on the day itself. */
export function nextClosure(holidays: ReadonlyMap<string, string | null>, weekly: (day: string) => boolean, today: string) {
  const shut = (d: string) => holidays.has(d) || weekly(d)
  let from = today
  if (!shut(today)) {
    const next = [...holidays.keys()].filter((d) => d > today && d <= addDays(today, 7)).sort()[0]
    if (!next) return null
    from = next
  }
  let to = from
  for (let i = 0; i < 60 && shut(addDays(to, 1)); i++) to = addDays(to, 1)
  // The first reason given in the run.
  let reason: string | null = null
  for (let d = from; d <= to && !reason; d = addDays(d, 1)) reason = holidays.get(d) ?? null
  return { from, to, reason, opens: addDays(to, 1), now: from === today }
}
