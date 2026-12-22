import type { ReactNode } from 'react'
import { goalProgress, signed } from './goal'
import { shortDay } from './progress-api'

/** The one big measurement: latest figure and its change since the first reading. With a goal weight the tile fills
 *  from the first weight towards the goal. `points` must not be empty. */
export function MeasureHero({ label, unit, points, goal, selected, onSelect, children }: {
  label: string; unit: string; points: { date: string; value: number }[]; goal?: number | null
  selected?: boolean; onSelect?: () => void; children?: ReactNode
}) {
  const first = points[0]
  const last = points[points.length - 1]
  const progress = goal ? goalProgress(first.value, last.value, goal) : null
  return (
    <section className={`relative isolate flex min-h-48 flex-col justify-between gap-2 overflow-hidden rounded-[var(--radius-lg)] border-2 bg-[var(--tile-lime)] p-4 text-[var(--tile-lime-fg)] ${selected ? 'border-foreground' : 'border-transparent'}`}>
      {progress && (
        <div role="meter" aria-label={`${label} goal`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fill * 100)} aria-valuetext={progress.text} className="absolute inset-0 -z-10">
          <div className="h-full rounded-r-[var(--radius-lg)] bg-black/15" style={{ width: `${progress.fill * 100}%` }} />
        </div>
      )}
      <h2 className="text-base font-extrabold">{label}</h2>
      <div>
        <p className="dot-num text-7xl">{last.value}<span className="unit">{unit}</span></p>
        {progress && <p className="mt-2 text-base font-extrabold">{progress.text}</p>}
        <p className="mt-2 text-base font-semibold">
          {points.length < 2 ? `First reading, ${shortDay(first.date)}` : `${signed(last.value - first.value, unit)} since ${shortDay(first.date)}`}
        </p>
        {children}
      </div>
      {onSelect && <button type="button" aria-pressed={selected} aria-label={`Show ${label} chart`} onClick={onSelect} className="absolute inset-0 rounded-[var(--radius-lg)]" />}
    </section>
  )
}
