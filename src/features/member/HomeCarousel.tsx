import { useRubberBand } from '@/lib/useRubberBand'
import { ArrowClockwise, CaretLeft, CaretRight, Trophy, UsersThree } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Block } from '@/components/kit'
import { Podium } from '@/components/ui/leaderboard-podium'
import { calm } from '@/lib/motion'
import { useFeed } from '../community/community-api'
import { useLeaderboardBoard } from './api'
import type { Slide } from './home-slides'
import { challenge } from './leaderboard-gap'
import { MembershipCard } from './MembershipCard'
import { SlideButton } from './SlideButton'

const EVERY_MS = 6000

/** The streak board as a challenge: who to pass and by how much, the top three with their streaks, and the way in. */
function RankSlide() {
  const query = useLeaderboardBoard('STREAK')
  const rows = query.data ?? []
  const { headline, place } = challenge(rows)
  return (
    <Block
      tone="lilac" size="hero" label="Leaderboard" icon={Trophy} loading={query.isPending}
      to={query.isError ? undefined : '/member/leaderboard'}
      action={query.isError ? { label: 'Try again', Icon: ArrowClockwise, onClick: () => void query.refetch() } : undefined}
      note={query.isError ? 'Couldn’t load' : undefined}
      visual={query.isError ? undefined : (
        <div className="flex flex-col gap-4">
          <div>
            <p className="break-words text-3xl font-black leading-9">{headline}</p>
            {place && <p className="mt-1 text-base font-bold">{place}</p>}
          </div>
          {rows.length > 0 && <Podium compact places={rows.slice(0, 3).map((r) => ({ rank: r.rank, name: r.display_name, isMe: r.is_me, value: r.value }))} />}
          <SlideButton>See everyone</SlideButton>
        </div>
      )}
    />
  )
}

/** The newest community post. */
function PostSlide() {
  const post = useFeed().data?.[0]
  if (!post) return null
  return (
    <Block
      tone="brown" size="hero" label="Community" icon={UsersThree} to="/member/community"
      visual={
        <div className="flex flex-col gap-4">
          <p className="line-clamp-4 break-words text-4xl font-black leading-10">{post.title}</p>
          <SlideButton>Read it</SlideButton>
        </div>
      }
    />
  )
}

const SLIDE: Record<Slide, () => ReactNode> = {
  membership: () => <MembershipCard to="/member/membership" />,
  leaderboard: () => <RankSlide />,
  post: () => <PostSlide />,
}

/** Swipeable pages with round dots, on native scroll snap. Each page fills the width and carries its own dots, so they move with it.
 *  `dots`: at the bottom right of each page, or at its top right. A PC also gets previous and next buttons.
 *  With `auto` it moves on its own until the member touches, focuses or swipes it. */
export function Pager({ label, pages, auto = false, dots = 'inside' }: { label: string; pages: { key: string; node: ReactNode }[]; auto?: boolean; dots?: 'inside' | 'top' }) {
  const track = useRef<HTMLDivElement>(null)
  useRubberBand(track)
  const [at, setAt] = useState(0)
  const [stopped, setStopped] = useState(false)
  const stop = () => setStopped(true)
  const go = (i: number, smooth = true) => {
    const el = track.current
    const page = el?.children[i] as HTMLElement | undefined
    if (el && page) el.scrollTo({ left: page.offsetLeft - (el.firstElementChild as HTMLElement).offsetLeft, behavior: smooth ? 'smooth' : 'auto' })
  }

  useEffect(() => {
    if (!auto || stopped) return
    const timer = window.setInterval(() => {
      if (!document.hidden) go((at + 1) % pages.length)
    }, EVERY_MS)
    return () => window.clearInterval(timer)
  }, [auto, stopped, at, pages.length])

  const many = pages.length > 1
  const arrow = 'kit-press pointer-events-auto hidden size-11 place-items-center rounded-full bg-[var(--occ-fg)] text-white disabled:opacity-30 lg:grid'
  return (
    <section aria-label={label} className="h-full min-w-0" onPointerDown={stop} onTouchStart={stop} onFocusCapture={stop} onWheel={stop} onKeyDown={stop}>
      <div
        ref={track}
        data-no-swipe
        onScroll={(e) => setAt(Math.min(pages.length - 1, Math.round(e.currentTarget.scrollLeft / (e.currentTarget.firstElementChild?.clientWidth || 1))))}
        className="flex h-full snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-none [scrollbar-width:none]"
      >
        {pages.map((p, n) => (
          <div key={p.key} className="w-full min-w-0 shrink-0 snap-start">
            <div className={`relative h-full [&>.kit-block]:h-full ${many ? 'kit-page' : ''}`}>
              {p.node}
              {many && (
                <div className={`pointer-events-none absolute right-4 z-10 flex h-11 items-center gap-2 text-[var(--occ-fg)] ${dots === 'top' ? 'top-2' : 'bottom-4'}`}>
                  <span aria-hidden="true" className="flex gap-2">
                    {pages.map((q, i) => <span key={q.key} className={`size-2 rounded-full bg-current ${i === n ? '' : 'opacity-30'}`} />)}
                  </span>
                  <button type="button" aria-label="Previous" disabled={n === 0} onClick={() => go(n - 1, !calm())} className={arrow}><CaretLeft size={20} weight="bold" aria-hidden="true" /></button>
                  <button type="button" aria-label="Next" disabled={n === pages.length - 1} onClick={() => go(n + 1, !calm())} className={arrow}><CaretRight size={20} weight="bold" aria-hidden="true" /></button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

/** The Home top card. */
export function HomeCarousel({ slides, auto, loading }: { slides: Slide[]; auto: boolean; loading: boolean }) {
  if (loading) return <Block tone="orange" size="hero" label="Your highlights" loading className="h-full" />
  if (slides.length === 0) return null
  return <Pager label="Highlights" auto={auto} pages={slides.map((s) => ({ key: s, node: SLIDE[s]() }))} />
}
