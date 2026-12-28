import { ArrowClockwise, Trophy } from '@phosphor-icons/react'
import { Block } from '@/components/kit'
import { useYogaBoard } from '../yoga/yoga-api'
import { useLeaderboardBoard, useYoga } from './api'
import { challenge } from './leaderboard-gap'

/** The streak board on Home: the member's place and who is next to catch. The whole card opens the leaderboard. */
export function RankCard({ className }: { className?: string }) {
  const { yoga } = useYoga()
  const gymBoard = useLeaderboardBoard('STREAK', !yoga)
  const yogaBoard = useYogaBoard('ALL', yoga)
  const query = yoga ? yogaBoard : gymBoard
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
