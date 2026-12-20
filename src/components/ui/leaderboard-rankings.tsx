"use client"

import * as React from "react"
import { CaretLeft, CaretRight } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"

interface LeaderboardRankingItem {
  userId: string
  rank: number
  userName: string
  byline?: string
  value: number
  displayed?: boolean
}

interface LeaderboardRankingsProps extends React.HTMLAttributes<HTMLDivElement> {
  rankings: LeaderboardRankingItem[]
  currentUserId?: string
  showPagination?: boolean
  defaultPageSize?: number
  /** Column heading for the number ("Days in a row"). */
  valueLabel?: string
}

const rowStyle = (i: number) => ({ "--row": i }) as React.CSSProperties

/** Every ranked person under the podium: a list on phones, a table on PC. Rows arrive one after another. */
function LeaderboardRankings({
  rankings,
  currentUserId,
  showPagination = false,
  defaultPageSize = 10,
  valueLabel = "Days in a row",
  className,
  ...props
}: LeaderboardRankingsProps) {
  const shown = rankings.filter((r) => r.displayed !== false)
  const [page, setPage] = React.useState(0)
  const pages = Math.max(1, Math.ceil(shown.length / defaultPageSize))
  const safePage = Math.min(page, pages - 1)
  const rows = showPagination ? shown.slice(safePage * defaultPageSize, (safePage + 1) * defaultPageSize) : shown

  return (
    <div className={cn("w-full", className)} {...props}>
      {/* Phones: a list. */}
      <ul key={`l${safePage}`} className="divide-y rounded-[var(--radius-lg)] border lg:hidden">
        {rows.map((r, i) => {
          const me = r.userId === currentUserId
          return (
            <li key={r.userId} style={rowStyle(i)} className={cn("row-in flex min-h-16 items-center gap-3 px-4", me && "lb-me bg-accent/10")}>
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-base font-extrabold tabular-nums">{r.rank}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.userName}{me ? " (you)" : ""}</span>
                {r.byline && <span className="block truncate text-sm text-muted-foreground">{r.byline}</span>}
              </span>
              <span className="text-lg font-extrabold tabular-nums">{r.value}</span>
            </li>
          )
        })}
      </ul>

      {/* PC: a table. */}
      <div className="hidden overflow-hidden rounded-[var(--radius-lg)] border lg:block">
        <table key={`t${safePage}`} className="w-full text-left">
          <caption className="sr-only">Leaderboard</caption>
          <thead className="border-b text-sm text-muted-foreground">
            <tr>
              <th scope="col" className="w-20 px-6 py-3 font-semibold">Rank</th>
              <th scope="col" className="px-6 py-3 font-semibold">Member</th>
              <th scope="col" className="px-6 py-3 text-right font-semibold">{valueLabel}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r, i) => {
              const me = r.userId === currentUserId
              return (
                <tr key={r.userId} style={rowStyle(i)} className={cn("row-in transition-colors duration-[var(--dur-press)] hover:bg-foreground/5 motion-reduce:transition-none", me && "lb-me bg-accent/10")}>
                  <td className="px-6 py-3 text-lg font-extrabold tabular-nums">{r.rank}</td>
                  <td className="px-6 py-3 text-base font-semibold">
                    {r.userName}{me ? " (you)" : ""}
                    {r.byline && <span className="ml-3 text-sm font-normal text-muted-foreground">{r.byline}</span>}
                  </td>
                  <td className="px-6 py-3 text-right text-lg font-extrabold tabular-nums">{r.value}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {showPagination && pages > 1 && (
        <nav aria-label="Leaderboard pages" className="mt-4 flex items-center justify-between">
          <button type="button" aria-label="Previous page" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} className="grid size-11 place-items-center rounded-full hover:bg-foreground/10 disabled:opacity-40"><CaretLeft size={22} aria-hidden="true" /></button>
          <span className="text-sm tabular-nums text-muted-foreground">Page {safePage + 1} of {pages}</span>
          <button type="button" aria-label="Next page" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)} className="grid size-11 place-items-center rounded-full hover:bg-foreground/10 disabled:opacity-40"><CaretRight size={22} aria-hidden="true" /></button>
        </nav>
      )}
    </div>
  )
}

export { LeaderboardRankings }
export type { LeaderboardRankingItem, LeaderboardRankingsProps }
