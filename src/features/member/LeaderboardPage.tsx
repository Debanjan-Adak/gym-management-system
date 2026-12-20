import { Ranking } from '@phosphor-icons/react'
import { LeaderboardCard as Board } from '@/components/ui/leaderboard-card'
import { QueryList } from '@/components/shared/QueryState'
import { StatTile, TONE } from '@/components/shared/StatTile'
import { useLeaderboard } from './pr-api'

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** Home tile: your rank on the streak leaderboard, opening the full board. */
export function LeaderboardCard() {
  const query = useLeaderboard(10)
  const me = query.data?.find((r) => r.is_me)
  return (
    <StatTile
      label="Leaderboard"
      value={query.isError ? '–' : me ? `#${me.rank}` : '–'}
      loading={query.isPending}
      aside={<Ranking size={20} weight="fill" aria-hidden="true" />}
      note={query.isError ? 'Couldn’t load' : me ? `${days(me.streak_days)} in a row` : 'Not ranked yet'}
      to="/member/leaderboard"
      className={`tile-hero h-full ${TONE.refYellow}`}
    />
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
