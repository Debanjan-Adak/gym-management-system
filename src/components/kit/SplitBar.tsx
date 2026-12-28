import { NoValue } from '@/components/shared/NoValue'
import type { CSSProperties } from 'react'
import { isMoney } from '@/lib/format'
import { segmentDots, splitBar } from './geometry'
import { usePick } from './usePick'
import type { Tone } from './types'

const DOTS = 20

export type SplitBarProps = {
  /** `text` is what is shown and read for the value (default the number). `tone` overrides the block's own colour. */
  segments: { label: string; value: number | null | undefined; text?: string; tone?: Tone }[]
  /** Names the bar for screen readers: "Days used". */
  label: string
  /** The goal or whole. Leave out to show shares of the sum. */
  total?: number
  /** A line across the bar (target pace, last month). */
  marker?: { at: number; label: string }
  /** Label and value of each segment written under the bar. Default true. */
  legend?: boolean
  loading?: boolean
}

/**
 * One row of 20 round dots, coloured in segments: a goal, days left, or shares. What is left of the total stays faint, so it needs no segment.
 *
 * @example
 * <SplitBar label="Membership days" total={90} segments={[{ label: 'Left', value: 28 }]} />
 */
export function SplitBar({ segments, label, total, marker, legend = true, loading }: SplitBarProps) {
  const pick = usePick()
  if (loading) return <div role="status" aria-busy="true" aria-label={`Loading ${label}`} className="flex flex-col gap-2 py-1"><div className="skeleton h-4 rounded-full" />{legend && <div className="h-5" />}</div>
  const g = splitBar(segments.map((s) => s.value), total, marker?.at)
  const said = segments.map((s) => `${s.label} ${s.value == null ? 'no data' : (s.text ?? s.value)}`)
  if (total != null) said.push(`of ${total}`)
  if (marker) said.push(marker.label)
  const fill = (i: number) => `kit-seg ${segments[i].tone ? `kit-tone-${segments[i].tone} kit-seg-tone` : `kit-seg-${Math.min(i, 2)}`} ${pick.over !== null && pick.over !== i ? 'kit-dim' : ''}`
  return (
    <div role="img" aria-label={`${label}: ${said.join(', ')}`} {...pick.chart} className="relative flex min-w-0 flex-col gap-2 py-1">
      {/* The marker is a taller bar between two dots. */}
      <svg viewBox={`0 -2 ${DOTS * 10} 14`} preserveAspectRatio="xMinYMid meet" className="block max-h-7 w-full">
        {segmentDots(g.widths, DOTS).map((s, i) => <circle key={i} cx={i * 10 + 5} cy={5} r={4} {...(s >= 0 && pick.column(s, true))} style={{ '--i': i } as CSSProperties} className={s < 0 ? 'kit-seg-rest' : fill(s)} />)}
        {g.marker !== null && <rect x={Math.min(DOTS - 1, Math.max(1, Math.round((g.marker / 100) * DOTS))) * 10 - 1} y={-2} width={2} height={14} rx={1} className="kit-marker" />}
      </svg>
      {legend && (
        <ul aria-hidden="true" className="flex min-h-5 flex-wrap gap-x-4 gap-y-1 text-sm leading-5">
          {segments.map((s, i) => (
            <li key={i} {...pick.column(i, true)} className="flex items-center gap-2">
              <span className={`size-3 shrink-0 rounded-full ${fill(i)}`} />
              {s.label} <span className={`font-bold ${isMoney(s.text) ? 'money' : ''}`}>{s.value == null ? <NoValue /> : (s.text ?? s.value)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
