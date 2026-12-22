import { ArrowClockwise, Trophy, UsersThree } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Block } from '@/components/kit'
import { Podium } from '@/components/ui/leaderboard-podium'
import { SlidePager } from '@/components/shared/SlidePager'
import { useFeed } from '../community/community-api'
import { useLeaderboardBoard } from './api'
import type { Slide } from './home-slides'
import { challenge } from './leaderboard-gap'
import { MembershipCard } from './MembershipCard'
import { SlideButton } from './SlideButton'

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
            <p className="whitespace-pre-line break-words pb-1 text-3xl font-black leading-[1.25]">{headline}</p>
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
          <p className="line-clamp-4 break-words pb-1 text-4xl font-black leading-[1.25]">{post.title}</p>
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

/** The Home top card. */
export function HomeCarousel({ slides, auto, loading }: { slides: Slide[]; auto: boolean; loading: boolean }) {
  if (loading) return <Block tone="orange" size="hero" label="Your highlights" loading className="h-full" />
  if (slides.length === 0) return null
  return <SlidePager label="Highlights" auto={auto} pages={slides.map((s) => ({ key: s, node: SLIDE[s]() }))} />
}
