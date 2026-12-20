import { Crown, Ranking } from '@phosphor-icons/react'
import type { CSSProperties } from 'react'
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
      avatar={<Avatar><span className="text-base font-extrabold tabular-nums">{r.rank}</span></Avatar>}
      title={r.display_name}
      tag={r.is_me ? <RowTag tone="info">You</RowTag> : undefined}
      value={<span className="text-lg font-extrabold tabular-nums">{days(r.streak_days)}</span>}
    />
  )
}

// First place takes the one strong colour; second and third are soft tiles. Heights step down like a podium.
const PODIUM = [
  { place: 1, tone: 'bg-accent! text-accent-foreground', height: 'h-40' },
  { place: 2, tone: 'bg-[var(--tile-lilac)]! text-[var(--occ-fg)]', height: 'h-32' },
  { place: 3, tone: 'bg-[var(--tile-sand)]! text-[var(--occ-fg)]', height: 'h-28' },
]

/** The top three on a podium (2nd, 1st, 3rd), each with its streak as the big number and a small label. */
function Podium({ rows }: { rows: LeaderRow[] }) {
  const order = [PODIUM[1], PODIUM[0], PODIUM[2]]
  return (
    <ol aria-label="Top three" className="mb-6 grid grid-cols-3 items-end gap-2">
      {order.map(({ place, tone, height }) => {
        const r = rows.find((x) => x.rank === place)
        if (!r) return <li key={place} />
        return (
          <li key={place} className="flex min-w-0 flex-col items-center gap-2">
            <Avatar>{place === 1 ? <Crown size={22} weight="fill" /> : <span className="text-base font-extrabold tabular-nums">{place}</span>}</Avatar>
            <p className="w-full truncate text-center text-sm font-bold">{r.display_name}{r.is_me ? ' (you)' : ''}</p>
            <div className={`flex w-full flex-col items-center justify-end rounded-[var(--radius-lg)] p-2 ${height} ${tone}`}>
              <span className="dot-num text-5xl leading-none">{r.streak_days}</span>
              <span className="mt-1 text-sm font-semibold">{r.streak_days === 1 ? 'day' : 'days'}</span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

/** PC: one plain table. */
function BoardTable({ rows }: { rows: LeaderRow[] }) {
  return (
    <div className="hidden overflow-hidden rounded-[var(--radius-lg)] border lg:block">
      <table className="w-full text-left">
        <caption className="sr-only">Day streak leaderboard</caption>
        <thead className="border-b text-sm text-muted-foreground">
          <tr>
            <th scope="col" className="w-20 px-6 py-3 font-semibold">Rank</th>
            <th scope="col" className="px-6 py-3 font-semibold">Member</th>
            <th scope="col" className="px-6 py-3 text-right font-semibold">Days in a row</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r, i) => (
            <tr key={`${r.rank}-${r.display_name}-${r.is_me}`} style={{ '--row': i } as CSSProperties} className={`row-in transition-colors duration-[var(--dur-press)] hover:bg-foreground/5 motion-reduce:transition-none ${r.is_me ? 'bg-accent/10' : ''}`}>
              <td className="px-6 py-3 text-lg font-extrabold tabular-nums">{r.rank}</td>
              <td className="px-6 py-3 text-base font-semibold">{r.display_name}{r.is_me && <span className="ml-2"><RowTag tone="info">You</RowTag></span>}</td>
              <td className="px-6 py-3 text-right text-lg font-extrabold tabular-nums">{r.streak_days}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function LeaderboardPage() {
  const query = useLeaderboard(20)
  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
  return (
    <>
      <QueryList query={query} emptyTitle="No streaks yet" emptyHint="Members on gym or gym and yoga plans who came in today or yesterday are ranked by days in a row. Yoga-only plans are not ranked.">
        {(rows) => (
          <section aria-labelledby="board-title" className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-6">
            <div className="mb-6">
              <h1 id="board-title" className="text-4xl font-black">Leaderboard</h1>
              <p className="mt-1 text-sm text-muted-foreground">Days in a row, as of {today}</p>
            </div>
            <Podium rows={rows} />
            <div className="lg:hidden">
              <ListCard>{rows.map((r) => <Row key={`${r.rank}-${r.display_name}-${r.is_me}`} r={r} />)}</ListCard>
            </div>
            <BoardTable rows={rows} />
          </section>
        )}
      </QueryList>
    </>
  )
}
