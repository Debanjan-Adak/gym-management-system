"use client"

import * as React from "react"
import { Crown } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"

interface LeaderboardRanking {
  userId: string
  userName: string
  rank: number
  value: number
}

interface LeaderboardPodiumProps extends React.HTMLAttributes<HTMLOListElement> {
  rankings: LeaderboardRanking[]
  currentUserId?: string
  /** Small label under each big number ("days"). */
  unit?: (value: number) => string
}

// First place takes the one strong colour; second and third are soft tiles. Heights step down like a podium.
const PLACES = {
  1: { tone: "bg-accent text-accent-foreground", height: "h-44", delay: 200 },
  2: { tone: "bg-[var(--tile-lilac)] text-[var(--occ-fg)]", height: "h-36", delay: 100 },
  3: { tone: "bg-[var(--tile-sand)] text-[var(--occ-fg)]", height: "h-28", delay: 0 },
} as const

/** Counts from 0 up to the value in 700ms (ease-out); straight to the value under reduced motion. */
function useCountUp(target: number, delay: number) {
  const [n, setN] = React.useState(0)
  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setN(target)
      return
    }
    let frame = 0
    const start = performance.now() + delay
    const tick = (now: number) => {
      const t = Math.min(Math.max((now - start) / 700, 0), 1)
      setN(Math.round(target * (1 - Math.pow(1 - t, 3))))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [target, delay])
  return n
}

function PodiumPlace({ place, ranking, isMe, unit }: { place: 1 | 2 | 3; ranking: LeaderboardRanking; isMe: boolean; unit: string }) {
  const { tone, height, delay } = PLACES[place]
  const shown = useCountUp(ranking.value, delay + 150)
  return (
    <li className="flex min-w-0 flex-col items-center gap-2" style={{ "--d": `${delay}ms` } as React.CSSProperties}>
      <span className="lb-fade grid size-11 place-items-center rounded-full bg-secondary text-base font-extrabold tabular-nums">
        {place === 1 ? <Crown size={22} weight="fill" className="lb-crown" aria-hidden="true" /> : place}
      </span>
      <p className="lb-fade w-full truncate text-center text-sm font-bold">
        {ranking.userName}
        {isMe ? " (you)" : ""}
      </p>
      <div className={cn("lb-rise flex w-full flex-col items-center justify-end rounded-[var(--radius-lg)] p-2", height, tone)}>
        <span className="dot-num text-5xl leading-none" style={{ marginBlock: 0 }} aria-label={`${ranking.value} ${unit}`}>
          {shown}
        </span>
        <span aria-hidden="true" className="mt-2 text-sm font-semibold">{unit}</span>
      </div>
    </li>
  )
}

/** The top three, second on the left, first in the middle, third on the right. */
function LeaderboardPodium({ rankings, currentUserId, unit = (v) => (v === 1 ? "day" : "days"), className, ...props }: LeaderboardPodiumProps) {
  const at = (place: 1 | 2 | 3) => rankings.find((r) => r.rank === place)
  return (
    <ol aria-label="Top three" className={cn("mx-auto grid w-full max-w-xl grid-cols-3 items-end gap-2", className)} {...props}>
      {([2, 1, 3] as const).map((place) => {
        const r = at(place)
        return r ? <PodiumPlace key={place} place={place} ranking={r} isMe={r.userId === currentUserId} unit={unit(r.value)} /> : <li key={place} />
      })}
    </ol>
  )
}

export { LeaderboardPodium }
export type { LeaderboardRanking, LeaderboardPodiumProps }
