import { ArrowClockwise, Trophy, UsersThree } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Block } from '@/components/kit'
import { SlidePager } from '@/components/shared/SlidePager'
import { useFeed } from '../community/community-api'
import { useYogaBoard } from '../yoga/yoga-api'
import { useLeaderboardBoard, useYoga } from './api'
import type { Slide } from './home-slides'
import { ClosedSlide, FoodSlide, HealthSlide, RecordSlide, TodaySlide, WeightSlide } from './HomeCards'
import { challenge } from './leaderboard-gap'
import { MembershipCard } from './MembershipCard'
import { SlideWords } from './SlideWords'

type BoardQuery = { data?: Parameters<typeof challenge>[0]; isPending: boolean; isError: boolean; refetch: () => unknown }

/** The streak board as a challenge: who to pass and by how much, and the way in. */
function RankSlide() {
  return useYoga().yoga ? <YogaRank /> : <GymRank />
}
const GymRank = () => <RankBlock query={useLeaderboardBoard('STREAK')} />
const YogaRank = () => <RankBlock query={useYogaBoard('ALL')} yoga />

function RankBlock({ query, yoga }: { query: BoardQuery; yoga?: boolean }) {
  const { headline, place } = challenge(query.data ?? [], yoga)
  return (
    <Block
      tone="lilac" size="hero" label="Leaderboard" icon={Trophy} loading={query.isPending}
      to={query.isError ? undefined : '/member/leaderboard'}
      action={query.isError ? { label: 'Try again', Icon: ArrowClockwise, onClick: () => void query.refetch() } : undefined}
      note={query.isError ? 'Couldn’t load' : undefined}
      visual={query.isError ? undefined : <SlideWords line={place ?? undefined} button="See everyone">{headline}</SlideWords>}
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
      visual={<SlideWords button="Read it">{post.title}</SlideWords>}
    />
  )
}

const SLIDE: Record<Slide, () => ReactNode> = {
  today: () => <TodaySlide />,
  closed: () => <ClosedSlide />,
  membership: () => <MembershipCard to="/member/membership" />,
  health: () => <HealthSlide />,
  food: () => <FoodSlide />,
  record: () => <RecordSlide />,
  weight: () => <WeightSlide />,
  leaderboard: () => <RankSlide />,
  post: () => <PostSlide />,
}

/** The Home top card. */
export function HomeCarousel({ slides, auto, loading }: { slides: Slide[]; auto: boolean; loading: boolean }) {
  if (loading) return <Block tone="orange" size="hero" label="Your highlights" loading className="h-full" />
  if (slides.length === 0) return null
  return <SlidePager label="Highlights" auto={auto} pages={slides.map((s) => ({ key: s, node: SLIDE[s]() }))} />
}
