import { useSyncExternalStore } from 'react'
import { useFeed } from '../community/community-api'
import { useMyTarget } from '../nutrition/nutrition-api'
import { useMySubscriptions, useUserId, useYogaOnly, pickCurrent } from './api'
import { homeSlides } from './home-slides'
import { useMembershipUrgent } from './MembershipCard'
import { useLeaderboard } from './pr-api'

const REDUCED = '(prefers-reduced-motion: reduce)'
const watchMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** The Home top card's slides from the member's own data. `loading` holds the card back, so slides never pop in one by one. */
export function useHomeSlides() {
  const yoga = useYogaOnly()
  const urgent = useMembershipUrgent()
  const subs = useMySubscriptions()
  const board = useLeaderboard(10)
  const target = useMyTarget(useUserId())
  const feed = useFeed()
  const reducedMotion = useSyncExternalStore(watchMotion, () => window.matchMedia(REDUCED).matches)
  const hasCalorieTarget = !!target.data?.target?.kcal
  return {
    loading: subs.isPending || (!yoga && board.isPending) || target.isPending || (!hasCalorieTarget && feed.isPending),
    ...homeSlides({
      // A failed load still gets the slide: the card says so and offers a retry.
      hasMembership: subs.isError || !!pickCurrent(subs.data ?? []),
      urgent,
      hasRank: !yoga && !!board.data?.some((r) => r.is_me),
      hasCalorieTarget,
      hasPost: !!feed.data?.length,
      reducedMotion,
    }),
  }
}
