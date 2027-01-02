import { FlowerLotus, UsersThree } from '@phosphor-icons/react'
import { lazy, Suspense, useState, type ReactNode } from 'react'
import { Block } from '@/components/kit'
import { SlidePager } from '@/components/shared/SlidePager'
import { AddFoodSheet } from '../nutrition/AddFoodSheet'
import { useFeed } from '../community/community-api'
import { useUserId, useYoga } from './api'
import { todayIST } from './dates'
import type { Slide } from './home-slides'
import { ClosedSlide, FoodSlide, HealthSlide, RecordSlide, TodaySlide, WeightSlide } from './HomeCards'
import { MembershipCard } from './MembershipCard'
import { RankSlide } from './RankCard'
import { SlideWords } from './SlideWords'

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

/** The plan. Lavender is for the class cards in yoga mode, so it is blue there, with the yoga icon. */
function PlanSlide() {
  const { yoga } = useYoga()
  return <MembershipCard to="/member/membership" tone={yoga ? 'blue' : 'orange'} icon={yoga ? FlowerLotus : undefined} />
}

const FirstFillSheet = lazy(async () => ({ default: (await import('../health/HealthProfile')).FirstFillSheet }))

const SLIDE: Record<Slide, (addFood: () => void, fillHealth: () => void) => ReactNode> = {
  rank: () => <RankSlide />,
  today: () => <TodaySlide />,
  closed: () => <ClosedSlide />,
  membership: () => <PlanSlide />,
  health: (_, fillHealth) => <HealthSlide onOpen={fillHealth} />,
  food: (addFood) => <FoodSlide onAdd={addFood} />,
  record: () => <RecordSlide />,
  weight: () => <WeightSlide />,
  post: () => <PostSlide />,
}

/** The Home top card. `narrow`: in half a row (.kit-narrow in kit.css), with the dots on a line of their own. */
export function HomeCarousel({ slides, auto, loading, narrow }: { slides: Slide[]; auto: boolean; loading: boolean; narrow?: boolean }) {
  const [addingFood, setAddingFood] = useState(false)
  const [fillingHealth, setFillingHealth] = useState(false)
  const userId = useUserId()
  if (!loading && slides.length === 0 && !fillingHealth) return null
  const card = loading ? <Block tone="orange" size="hero" label="Your highlights" loading className="h-full" />
    : <SlidePager label="Highlights" auto={auto} dots={narrow ? 'below' : 'inside'} pages={slides.map((s) => ({ key: s, node: SLIDE[s](() => setAddingFood(true), () => setFillingHealth(true)) }))} />
  return (
    <>
      {narrow ? <div className="kit-narrow min-w-0">{card}</div> : card}
      <AddFoodSheet open={addingFood} onClose={() => setAddingFood(false)} day={todayIST()} />
      {fillingHealth && userId && <Suspense fallback={null}><FirstFillSheet memberId={userId} onClose={() => setFillingHealth(false)} /></Suspense>}
    </>
  )
}
