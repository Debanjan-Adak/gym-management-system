import { useSyncExternalStore } from 'react'
import { useFeed } from '../community/community-api'
import { useMySubscriptions, useYogaOnly, pickCurrent } from './api'
import { homeSlides } from './home-slides'
import { useMembershipUrgent } from './MembershipCard'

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
  const feed = useFeed()
  const reducedMotion = useSyncExternalStore(watchMotion, () => window.matchMedia(REDUCED).matches)
  return {
    loading: subs.isPending || feed.isPending,
    ...homeSlides({
      // A failed load still gets the slide: the card says so and offers a retry.
      hasMembership: subs.isError || !!pickCurrent(subs.data ?? []),
      urgent,
      hasBoard: !yoga,
      hasPost: !!feed.data?.length,
      reducedMotion,
    }),
  }
}
