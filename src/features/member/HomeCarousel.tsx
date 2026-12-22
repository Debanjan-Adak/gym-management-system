import { UsersThree } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { TILE, TILE_LABEL, TONE } from '@/components/shared/StatTile'
import { formatAgo } from '@/lib/format'
import { useFeed } from '../community/community-api'
import { NutritionCard } from '../nutrition/NutritionCard'
import type { Slide } from './home-slides'
import { LeaderboardCard } from './LeaderboardPage'
import { MembershipCard } from './MembershipCard'

const EVERY_MS = 6000

/** The newest community post, shown when there is no calorie target to count against. */
function PostSlide() {
  const post = useFeed().data?.[0]
  if (!post) return null
  return (
    <Link to="/member/community" className={`${TILE} tile-hero justify-between gap-4 ${TONE.refLilac}`}>
      <span className="flex items-center justify-between gap-2">
        <span className={TILE_LABEL}>Community</span>
        <UsersThree size={20} weight="fill" aria-hidden="true" />
      </span>
      <span className="line-clamp-3 text-2xl font-black leading-8">{post.title}</span>
      <span className="text-base font-semibold">{post.author_label}{post.published_at ? ` · ${formatAgo(post.published_at)}` : ''}</span>
    </Link>
  )
}

const SLIDE: Record<Slide, () => React.ReactNode> = {
  membership: () => <MembershipCard to="/member/membership" />,
  leaderboard: () => <LeaderboardCard />,
  calories: () => <NutritionCard />,
  post: () => <PostSlide />,
}

/** The Home top card: swipe between slides. It moves on its own until the member touches, focuses or swipes it. */
export function HomeCarousel({ slides, auto, loading }: { slides: Slide[]; auto: boolean; loading: boolean }) {
  const track = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const [stopped, setStopped] = useState(false)
  const stop = () => setStopped(true)

  useEffect(() => {
    if (!auto || stopped || loading) return
    const timer = window.setInterval(() => {
      const el = track.current
      if (!el || document.hidden) return
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % el.children.length
      el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
    }, EVERY_MS)
    return () => window.clearInterval(timer)
  }, [auto, stopped, loading])

  if (loading) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" label="Loading your highlights" />
  if (slides.length === 0) return null
  return (
    <section aria-label="Highlights" onPointerDown={stop} onTouchStart={stop} onFocusCapture={stop} onWheel={stop} onKeyDown={stop}>
      <div
        ref={track}
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      >
        {slides.map((s) => (
          <div key={s} className="w-full shrink-0 snap-start [&>*]:h-full">{SLIDE[s]()}</div>
        ))}
      </div>
      {slides.length > 1 && (
        <div aria-hidden="true" className="mt-2 flex justify-end gap-2 pr-4">
          {slides.map((s, i) => <span key={s} className={`size-2 rounded-full ${i === at ? 'bg-accent' : 'bg-[var(--border-strong)]'}`} />)}
        </div>
      )}
    </section>
  )
}
