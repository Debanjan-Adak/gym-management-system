import { ArrowClockwise, Crown, Medal, Trophy } from '@phosphor-icons/react'
import { Block } from '@/components/kit'
import { Trend } from '@/components/shared/Trend'
import { useYogaBoard } from '../yoga/yoga-api'
import { useLeaderboardBoard, useYoga } from './api'
import { challenge, standing, type Standing } from './leaderboard-gap'
import { SlideButton } from './SlideButton'
import { SlideWords } from './SlideWords'

/** The streak board of the member's mode: gym days, or yoga classes. */
export function useMyBoard() {
  const { yoga } = useYoga()
  const gymBoard = useLeaderboardBoard('STREAK', !yoga)
  const yogaBoard = useYogaBoard('ALL', yoga)
  return { yoga, query: yoga ? yogaBoard : gymBoard }
}

const LOOK: Record<Standing['kind'], { label: string; icon: typeof Trophy }> = {
  first: { label: 'First place', icon: Crown },
  podium: { label: 'Top three', icon: Medal },
  up: { label: 'Moving up', icon: Trophy },
  down: { label: 'Leaderboard', icon: Trophy },
  steady: { label: 'Leaderboard', icon: Trophy },
  none: { label: 'Leaderboard', icon: Trophy },
}

/** The leaderboard among the top cards of Home, always there: the place now, places moved, and who is next. */
export function RankSlide() {
  const { yoga, query } = useMyBoard()
  const tone = yoga ? 'pink' : 'lilac'
  if (query.isPending) return <Block tone={tone} size="hero" label="Leaderboard" loading />
  if (query.isLoadingError) return (
    <Block tone={tone} size="hero" icon={Trophy} label="Leaderboard" onOpen={() => void query.refetch()} visual={<SlideWords button="Try again">Couldn’t load</SlideWords>} />
  )
  const { kind, rank, moved, line } = standing(query.data ?? [], yoga)
  const { label, icon } = LOOK[kind]
  if (rank === null) return (
    <Block tone={tone} size="hero" icon={icon} label={label} to="/member/leaderboard" visual={<SlideWords button="Leaderboard">{line}</SlideWords>} />
  )
  const places = `${Math.abs(moved)} ${Math.abs(moved) === 1 ? 'place' : 'places'}`
  return (
    <Block tone={tone} size="hero" icon={icon} label={label} to="/member/leaderboard" className="kit-stack" figure={`#${rank}`}
      note={<>{moved !== 0 && <span className="mr-2"><Trend direction={moved > 0 ? 'up' : 'down'} value={places} label={`${moved > 0 ? 'Up' : 'Down'} ${places}`} /></span>}{line}</>}
      visual={<SlideButton>Leaderboard</SlideButton>} />
  )
}

/** The streak board on Home: the member's place and who is next to catch. The whole card opens the leaderboard. */
export function RankCard({ className }: { className?: string }) {
  const { yoga, query } = useMyBoard()
  const { headline, rank } = challenge(query.data ?? [], yoga)
  const failed = query.isLoadingError
  return (
    <Block
      tone={yoga ? 'pink' : 'lilac'} size="wide" label="Leaderboard" icon={Trophy} loading={query.isPending} className={className}
      to={failed ? undefined : '/member/leaderboard'}
      action={failed ? { label: 'Try again', Icon: ArrowClockwise, onClick: () => void query.refetch() } : undefined}
      figure={failed || !rank ? undefined : `#${rank}`} note={failed ? 'Couldn’t load' : headline}
    />
  )
}
