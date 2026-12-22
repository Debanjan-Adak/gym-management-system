// Which slides the Home top card shows, in what order, and whether it moves by itself. Pure, so it can be tested.

export type Slide = 'membership' | 'leaderboard' | 'calories' | 'post'

export function homeSlides(v: {
  hasMembership: boolean
  /** Expiring, expired or awaiting payment. */
  urgent: boolean
  /** Everyone but yoga-only members, ranked or not yet. */
  hasBoard: boolean
  hasCalorieTarget: boolean
  hasPost: boolean
  reducedMotion: boolean
}): { slides: Slide[]; auto: boolean } {
  const slides: Slide[] = []
  // Membership is listed first, so an urgent one is already in front.
  if (v.hasMembership) slides.push('membership')
  if (v.hasBoard) slides.push('leaderboard')
  if (v.hasCalorieTarget) slides.push('calories')
  else if (v.hasPost) slides.push('post')
  return { slides, auto: slides.length > 1 && !v.urgent && !v.reducedMotion }
}
