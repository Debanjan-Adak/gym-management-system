import { dotCounts, shownLabels } from './geometry'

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
 * a dash under an empty column.
 *
 * @example
 * <DotColumns caption="Check-ins by hour" data={hours.map((h) => ({ label: h.label, value: h.count }))} highlight={nowIndex} />
 */
export function DotColumns({ data, caption, highlight = -1, maxDots = 6, loading }: DotColumnsProps) {
  const { counts } = dotCounts(data.map((d) => d.value), maxDots)
  const shown = shownLabels(data.length, highlight)
  const column = (i: number) => (
    <span className="flex w-full flex-col-reverse items-center gap-1">
      {Array.from({ length: maxDots }, (_, dot) => (
        <span key={dot} className={`aspect-square w-full max-w-4 rounded-full ${loading ? 'skeleton' : dot >= (counts[i] ?? 0) ? 'kit-dot-empty' : highlight >= 0 && i !== highlight ? 'kit-dot-soft' : 'kit-dot'}`} />
      ))}
    </span>
  )
  return (
    <figure aria-label={loading ? `Loading ${caption}` : caption} aria-busy={loading || undefined} className="m-0 min-w-0">
      <div aria-hidden="true" className="flex items-end gap-1">
        {data.map((d, i) => (
          <span key={i} className="flex min-w-0 flex-1 flex-col items-center gap-2">
            {column(i)}
            <span className="relative h-5 w-full">
              {!loading && (shown[i] || d.value == null) && (
                <span className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-sm leading-5 ${i === highlight ? 'font-bold' : ''}`}>{d.value == null ? '–' : d.label}</span>
              )}
            </span>
          </span>
        ))}
      </div>
      {!loading && <ul className="sr-only">{data.map((d, i) => <li key={i}>{d.label}: {d.value ?? 'no data'}</li>)}</ul>}
    </figure>
  )
}
