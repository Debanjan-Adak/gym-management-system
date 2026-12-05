import { ArrowUp } from '@phosphor-icons/react'
import { useId } from 'react'

// Small charts that live inside a tile, next to its figure (idea from the Corbel dashboard's KPI tiles). They draw in
// the tile's own text colour (currentColor), so the same chart works on an orange, yellow, white or dark tile. They draw
// in once when they appear (no counting numbers); reduced motion shows them finished.

/** The Corbel dashboard's revenue sparkline, ported as is (same 84x40 geometry, gradient fill, 2.2 stroke, hollow end
 *  dot), drawn in the tile's text colour. The line traces in, then the fill and the dot fade in. */
export function Spark({ values, className = 'h-10 w-[84px]' }: { values: number[]; className?: string }) {
  const id = useId().replace(/:/g, '')
  if (values.length < 2) return null
  const lo = Math.min(...values) * 0.9
  const hi = Math.max(...values)
  const xy = values.map((v, i) => [4 + i * (76 / (values.length - 1)), 34 - ((v - lo) / (hi - lo || 1)) * 28] as const)
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const [ex, ey] = xy[xy.length - 1]
  return (
    <svg viewBox="0 0 84 40" aria-hidden="true" className={`overflow-visible ${className}`}>
      <defs>
        <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity={0.28} />
          <stop offset="1" stopColor="currentColor" stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${line} L80 40 L4 40 Z`} fill={`url(#${id}g)`} className="chart-fade" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="chart-draw" />
      <circle cx={ex} cy={ey} r={3.2} fill="var(--surface)" stroke="currentColor" strokeWidth={2.2} className="chart-fade" />
    </svg>
  )
}

/** Bars in shallow wells, oldest first; the last bar (now) is solid, the rest half strength. */
export function MiniBars({ values, className = 'h-12 w-24' }: { values: number[]; className?: string }) {
  if (values.length === 0) return null
  const max = Math.max(1, ...values)
  return (
    <span aria-hidden="true" className={`flex items-stretch gap-[3px] ${className}`}>
      {values.map((v, i) => (
        <span key={i} className="relative flex-1 overflow-hidden rounded-[4px] bg-current/10">
          <span
            className={`chart-grow absolute inset-x-0 bottom-0 rounded-[4px] bg-current ${i === values.length - 1 ? '' : 'opacity-45'}`}
            style={{ height: `${Math.max(6, (v / max) * 100)}%`, animationDelay: `${i * 50}ms` }}
          />
        </span>
      ))}
    </span>
  )
}

/** "▲ 5% vs last month" as a small pill. Up and down are said with the arrow and the word, not only colour. */
export function DeltaChip({ pct, vs }: { pct: number; vs: string }) {
  const down = pct < 0
  return (
    <span className="inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full bg-current/12 px-2 text-[0.8125rem] font-bold">
      <ArrowUp size={12} weight="bold" aria-hidden="true" className={down ? 'rotate-180' : ''} />
      <span className="sr-only">{down ? 'down' : 'up'} </span>
      {Math.abs(pct)}% <span className="font-medium opacity-75">vs {vs}</span>
    </span>
  )
}

/** A tile chart with its range named underneath ("Jul" … "Dec", the latest bold), so a glance says what it covers. */
export function TileTrend({ from, to, children }: { from: string; to: string; children: React.ReactNode }) {
  return (
    <span className="flex flex-col items-stretch">
      {children}
      <span className="mt-1 flex justify-between text-[0.75rem] leading-none">
        <span className="opacity-70">{from}</span>
        <span className="font-extrabold">{to}</span>
      </span>
    </span>
  )
}
