import { Ranking } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { LeaderboardCard as Board } from '@/components/ui/leaderboard-card'
import { QueryList } from '@/components/shared/QueryState'
import { Figure } from '@/components/shared/Figure'
import { TILE, TILE_LABEL, TONE } from '@/components/shared/StatTile'
import { useMyVisitTimes } from './api'
import { visitDate } from './attendance-stats'
import { WeekRings } from './WeekRings'
import { useLeaderboard } from './pr-api'

/** Home slide: your rank on the streak leaderboard, with a word of praise and this week's visits. Opens the full board. */
export function LeaderboardCard() {
  const me = useLeaderboard(10).data?.find((r) => r.is_me)
  const visits = useMyVisitTimes()
  if (!me) return null
  const came = new Set((visits.data ?? []).map((v) => visitDate(v.check_in)))
  return (
    <Link to="/member/leaderboard" className={`${TILE} tile-hero ${TONE.refPink}`}>
      <span className="flex min-h-6 items-center justify-between gap-2">
        <span className={TILE_LABEL}>Leaderboard</span>
        <Ranking size={20} weight="fill" aria-hidden="true" />
      </span>
      <Figure value={`#${me.rank}`} />
      {/* Praise and this week's visits, only on a streak. The day count stays on the streak tile, so it is not said twice. */}
      {me.streak_days > 1 && (
        <span className="mt-2 flex flex-col gap-2">
          <span className="text-base font-semibold">Keep it up, you are on a streak!</span>
          <WeekRings days={came} small />
        </span>
      )}
    </Link>
  )
}

export default function LeaderboardPage() {
  const query = useLeaderboard(20)
  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
  return (
    <QueryList query={query} emptyTitle="No streaks yet" emptyHint="Members on gym or gym and yoga plans who came in today or yesterday are ranked by days in a row. Yoga-only plans are not ranked.">
      {(rows) => {
        // Ties share a rank in the data; the page lists by position so every member gets a row and a podium slot.
        const items = rows.map((r, i) => ({ userId: String(i + 1), rank: i + 1, userName: r.display_name, value: r.streak_days, displayed: true }))
        return (
          <Board
            subtitle={`Days in a row, as of ${today}`}
            podiumRankings={items.filter((r) => r.rank <= 3)}
            rankings={items}
            currentUserId={String(rows.findIndex((r) => r.is_me) + 1 || '')}
          />
        )
      }}
    </QueryList>
  )
}
