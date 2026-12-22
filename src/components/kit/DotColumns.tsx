import { NoValue } from '@/components/shared/NoValue'
import type { CSSProperties } from 'react'
import { dotCounts, shownLabels } from './geometry'
import { usePick } from './usePick'

export type DotColumnsProps = {
  data: { label: string; value: number | null | undefined }[]
  /** Names the chart for screen readers: "Check-ins by hour". */
  caption: string
  /** Index of the column to pick out (the current hour). Others are drawn in the same colour, a little lighter. */
  highlight?: number
  /** Dots in a full column. Large counts are grouped: one dot then stands for several. */
  maxDots?: number
  loading?: boolean
}

/**
 * Columns of round dots, for counts by hour or day. Takes its colours from the Block around it. A missing value shows
 * a dash under an empty column. Pointing at (or tapping) a column shows its number.
 *
 * @example
 * <DotColumns caption="Check-ins by hour" data={hours.map((h) => ({ label: h.label, value: h.count }))} highlight={nowIndex} />
 */
export function DotColumns({ data, caption, highlight = -1, maxDots = 6, loading }: DotColumnsProps) {
  const pick = usePick()
  const on = pick.over ?? highlight
  const { counts } = dotCounts(data.map((d) => d.value), maxDots)
  // Hour labels ("10 am") are wide, so a long row writes only about four of them.
  const shown = shownLabels(data.length, on, data.length > 8 ? 4 : 7)
  const column = (i: number) => (
    <span className="flex w-full flex-col-reverse items-center gap-1">
      {Array.from({ length: maxDots }, (_, dot) => (
        <span key={dot} className={`aspect-square w-full max-w-4 rounded-full ${loading ? 'skeleton' : dot >= (counts[i] ?? 0) ? 'kit-dot-empty' : on >= 0 && i !== on ? 'kit-dot-soft' : 'kit-dot'}`} style={{ '--i': i + dot } as CSSProperties} />
      ))}
    </span>
  )
  return (
    <figure aria-label={loading ? `Loading ${caption}` : caption} aria-busy={loading || undefined} className="relative m-0 min-w-0" {...pick.chart}>
      <div aria-hidden="true" className="flex items-end gap-1">
        {data.map((d, i) => (
          <span key={i} {...(!loading && pick.column(i))} className="kit-col flex min-w-0 flex-1 flex-col items-center gap-2">
            {column(i)}
            <span className="relative h-5 w-full">
              {i === pick.over && d.value != null ? (
                <span className={`kit-bubble absolute z-10 whitespace-nowrap rounded-full px-2 text-sm font-bold leading-5 ${i < 2 ? 'left-0' : i > data.length - 3 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}>{d.label}: {d.value}</span>
              ) : !loading && (shown[i] || d.value == null) && (
                <span className={`absolute ${data.length > 8 && i === 0 ? 'left-0' : data.length > 8 && i === data.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'} whitespace-nowrap text-sm leading-5 ${i === on ? 'font-bold' : ''}`}>{d.value == null ? <NoValue /> : d.label}</span>
              )}
            </span>
          </span>
        ))}
      </div>
      {!loading && <ul className="sr-only">{data.map((d, i) => <li key={i}>{d.label}: {d.value ?? 'no data'}</li>)}</ul>}
    </figure>
  )
}
