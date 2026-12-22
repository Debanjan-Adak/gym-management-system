import { splitBar } from './geometry'
import type { Tone } from './types'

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
 * One thick rounded bar in segments: a goal, used and left, or shares.
 *
 * @example
 * <SplitBar label="Membership days" segments={[{ label: 'Used', value: 62 }, { label: 'Left', value: 28, tone: 'paper' }]} />
 */
export function SplitBar({ segments, label, total, marker, legend = true, loading }: SplitBarProps) {
  if (loading) return <div role="status" aria-busy="true" aria-label={`Loading ${label}`} className="flex flex-col gap-2 py-1"><div className="skeleton h-8 rounded-full" />{legend && <div className="h-5" />}</div>
  const g = splitBar(segments.map((s) => s.value), total, marker?.at)
  const said = segments.map((s) => `${s.label} ${s.value == null ? 'no data' : (s.text ?? s.value)}`)
  if (total != null) said.push(`of ${total}`)
  if (marker) said.push(marker.label)
  const fill = (i: number) => (segments[i].tone ? `kit-tone-${segments[i].tone} kit-card` : `kit-seg-${Math.min(i, 2)}`)
  return (
    <div role="img" aria-label={`${label}: ${said.join(', ')}`} className="flex min-w-0 flex-col gap-2 py-1">
      <div className="relative">
        <div className="kit-track flex h-8 overflow-hidden rounded-full">
          {g.widths.map((w, i) => w > 0 && <span key={i} className={`h-full min-w-2 ${fill(i)}`} style={{ width: `${w}%` }} />)}
        </div>
        {g.marker !== null && <span className="kit-marker absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full" style={{ left: `${g.marker}%` }} />}
      </div>
      {legend && (
        <ul aria-hidden="true" className="flex min-h-5 flex-wrap gap-x-4 gap-y-1 text-sm leading-5">
          {segments.map((s, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className={`size-3 shrink-0 rounded-full ${fill(i)}`} />
              {s.label} <span className="font-bold">{s.value == null ? '–' : (s.text ?? s.value)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
