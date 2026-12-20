import { Crown, Ranking } from '@phosphor-icons/react'
import { QueryList } from '@/components/shared/QueryState'
import { Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { StatTile, TONE } from '@/components/shared/StatTile'
import { useLeaderboard, type LeaderRow } from './pr-api'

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
      className={`tile-hero h-full ${TONE.lime}`}
    />
  )
}

function Row({ r }: { r: LeaderRow }) {
  return (
    <CompactRow
      avatar={<Avatar>{r.rank === 1 ? <Crown size={22} weight="fill" /> : <span className="text-base font-extrabold tabular-nums">{r.rank}</span>}</Avatar>}
      title={r.display_name}
      tag={r.is_me ? <RowTag tone="info">You</RowTag> : undefined}
      value={<span className="text-lg font-extrabold tabular-nums">{days(r.streak_days)}</span>}
    />
  )
}

export default function LeaderboardPage() {
  const query = useLeaderboard(20)
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Leaderboard</h1>
      <QueryList query={query} emptyTitle="No streaks yet" emptyHint="Members on gym or gym and yoga plans who came in today or yesterday are ranked by days in a row. Yoga-only plans are not ranked.">
        {(rows) => <ListCard>{rows.map((r) => <Row key={`${r.rank}-${r.display_name}-${r.is_me}`} r={r} />)}</ListCard>}
      </QueryList>
    </>
  )
}
