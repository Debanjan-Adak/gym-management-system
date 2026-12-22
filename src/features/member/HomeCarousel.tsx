import { ArrowClockwise, ForkKnife, Trophy, UsersThree } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Block, Ring } from '@/components/kit'
import { Podium } from '@/components/ui/leaderboard-podium'
import { useFeed } from '../community/community-api'
import { add, nutrientsOf, useDayLog, useMyTarget, ZERO } from '../nutrition/nutrition-api'
import { useLeaderboardBoard, useUserId } from './api'
import { todayIST } from './dates'
import type { Slide } from './home-slides'
import { MembershipCard } from './MembershipCard'

const EVERY_MS = 6000

/** Your place on the streak board, with the top three as blocks. */
function RankSlide() {
  const query = useLeaderboardBoard('STREAK')
  const rows = query.data ?? []
  const me = rows.find((r) => r.is_me)
  return (
    <Block
      tone="lilac" size="hero" label="Leaderboard" icon={Trophy} loading={query.isPending} className="pb-8 [--fig-cap:4rem]"
      to={query.isError ? undefined : '/member/leaderboard'}
      action={query.isError ? { label: 'Try again', Icon: ArrowClockwise, onClick: () => void query.refetch() } : undefined}
      figure={me ? `#${me.rank}` : undefined}
      note={query.isError ? 'Couldn’t load' : me ? undefined : 'Visit today to get on the board'}
      visual={rows.length > 0 ? <Podium compact places={rows.slice(0, 3).map((r) => ({ rank: r.rank, name: r.display_name, isMe: r.is_me }))} /> : undefined}
    />
  )
}

/** Calories eaten today against the daily target, as a ring. */
function CaloriesSlide() {
  const log = useDayLog(todayIST())
  const target = useMyTarget(useUserId()).data?.target?.kcal
  const kcal = Math.round((log.data ?? []).reduce((s, r) => (r.foods ? add(s, nutrientsOf(r.foods, Number(r.grams))) : s), ZERO).kcal)
  return (
    <Block
      tone="brown" size="hero" label="Calories" icon={ForkKnife} to="/member/nutrition" className="pb-8"
      loading={log.isPending}
      visual={<Ring label="Calories today" size="lg" value={log.isError ? null : kcal} max={target} center={log.isError ? '–' : kcal.toLocaleString('en-IN')} sub={target ? `of ${target.toLocaleString('en-IN')}` : undefined} />}
    />
  )
}

/** The newest community post, shown when there is no calorie target to count against. */
function PostSlide() {
  const post = useFeed().data?.[0]
  if (!post) return null
  return (
    <Block
      tone="brown" size="hero" label="Community" icon={UsersThree} to="/member/community" className="pb-8"
      visual={<p className="line-clamp-4 break-words text-3xl font-black leading-10">{post.title}</p>}
    />
  )
}

const SLIDE: Record<Slide, () => ReactNode> = {
  membership: () => <MembershipCard to="/member/membership" className="pb-8" />,
  leaderboard: () => <RankSlide />,
  calories: () => <CaloriesSlide />,
  post: () => <PostSlide />,
}

/** Swipeable pages with round dots, on native scroll snap. `dots`: over the bottom right of the pages, or in a row above, where the next page also shows its edge.
 *  With `auto` it moves on its own until the member touches, focuses or swipes it. */
export function Pager({ label, pages, auto = false, dots = 'inside' }: { label: string; pages: { key: string; node: ReactNode }[]; auto?: boolean; dots?: 'inside' | 'top' }) {
  const track = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(0)
  const [stopped, setStopped] = useState(false)
  const stop = () => setStopped(true)

  useEffect(() => {
    if (!auto || stopped) return
    const timer = window.setInterval(() => {
      const el = track.current
      if (!el || document.hidden) return
      const next = (Math.round(el.scrollLeft / el.clientWidth) + 1) % el.children.length
      el.scrollTo({ left: next * (el.clientWidth + 8), behavior: 'smooth' })
    }, EVERY_MS)
    return () => window.clearInterval(timer)
  }, [auto, stopped])

  const top = dots === 'top'
  return (
    <section aria-label={label} className="relative flex h-full flex-col gap-2" onPointerDown={stop} onTouchStart={stop} onFocusCapture={stop} onWheel={stop} onKeyDown={stop}>
      {pages.length > 1 && (
        <div aria-hidden="true" className={`pointer-events-none flex gap-2 ${top ? 'justify-center text-foreground' : 'absolute bottom-3 right-4 z-10 text-[var(--occ-fg)]'}`}>
          {pages.map((p, i) => <span key={p.key} className={`size-2 rounded-full bg-current ${i === at ? '' : 'opacity-30'}`} />)}
        </div>
      )}
      <div
        ref={track}
        data-no-swipe
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.firstElementChild?.clientWidth || 1)))}
        className="flex grow gap-2 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]"
      >
        {pages.map((p) => (
          <div key={p.key} className={`${top && pages.length > 1 ? 'w-[calc(100%-2rem)]' : 'w-full'} min-w-0 shrink-0 snap-start [&>*]:h-full`}>{p.node}</div>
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
