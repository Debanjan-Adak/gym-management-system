import { NoValue } from '@/components/shared/NoValue'
import type { CSSProperties } from 'react'
import { isMoney } from '@/lib/format'
import { useWide } from '@/lib/useWide'
import { pillBars, shownLabels } from './geometry'
import { usePick } from './usePick'

export type PillBarsProps = {
  /** `value` null or undefined means no data (not zero). */
  data: { label: string; value: number | null | undefined }[]
  /** Names the chart for screen readers: "Revenue by month". */
  caption: string
  /** Turns a value into text for the bubble and screen readers. */
  format?: (value: number) => string
  /** Index of the bar with the bubble. Default: the last one with a value. -1 for none. */
  highlight?: number
  /** Plot height: md 128px, lg 176px (hero blocks). */
  size?: 'md' | 'lg'
  /** Writes every value over its bar at all times (none for zero), with no picking. Says where each label goes:
   *  0 not written, 1 under the bar, 2 one line lower. */
  tags?: number[]
  /** Makes each bar a button that fills a list elsewhere on the page. `highlight` then says which one is picked. */
  onPick?: (index: number) => void
  loading?: boolean
}

/**
 * Chunky rounded bars, one highlighted with its value in a bubble, short labels below. Pointing at (or tapping) another bar picks that one. Takes its colours from the Block
 * around it. A phone shows the bars alone, with the value only for a bar that is tapped. A loss is a small
 * hollow pill standing on the same line: the chart never goes below zero. A missing value is a dash, never an empty bar.
 *
 * @example
 * <PillBars caption="Net by month" format={inr} data={months.map((m) => ({ label: m.short, value: m.net }))} />
 */
export function PillBars({ data, caption, format = String, highlight, size = 'md', tags, onPick, loading }: PillBarsProps) {
  const pick = usePick()
  const wide = useWide()
  const height = size === 'lg' ? 'h-32 lg:h-44' : 'h-24 lg:h-32'
  const room = tags ? 'pt-6' : wide ? 'pt-8' : 'pt-2'
  if (loading) return <div role="status" aria-busy="true" aria-label={`Loading ${caption}`} className={`flex flex-col gap-2 ${room}`}><div className={`skeleton rounded-[var(--radius-md)] ${height}`} /><div className="h-5" /></div>
  const lost = (v: number | null | undefined) => v != null && v < 0
  const values = data.map((d) => (lost(d.value) ? 0 : d.value))
  const at = (tags ? undefined : pick.over) ?? highlight ?? values.reduce<number>((last, v, i) => (v == null ? last : i), -1)
  // A PC column is wide enough for its label; on a phone the first and last labels stay inside the card.
  const under = (i: number) => (wide || tags ? 'left-1/2 -translate-x-1/2' : edge(i))
  const { base, bars } = pillBars(values)
  const shown = tags ?? shownLabels(data.length, at).map(Number)
  const text = (v: number | null | undefined) => (v == null ? 'no data' : format(v))
  const edge = (i: number) => (data.length > 2 && i === 0 ? 'left-0' : data.length > 2 && i === data.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2')
  return (
    <figure aria-label={caption} className="relative m-0 min-w-0" {...pick.chart}>
      <div aria-hidden={!onPick || undefined} className={`flex flex-col gap-2 ${room}`}>
        <div className={`flex items-stretch gap-1 ${height}`}>
          {bars.map((b, i) => {
            const on = i === at && b.kind !== 'none'
            const top = b.kind === 'up' ? b.bottom + b.height : base
            return (
              <div key={i} {...(!tags && pick.column(i))} className="kit-col relative min-w-0 flex-1" style={{ '--i': i } as CSSProperties}>
                {onPick && <button type="button" aria-label={`${data[i].label}: ${text(data[i].value)}`} onClick={(e) => { e.stopPropagation(); onPick(i) }}
                  className="absolute inset-x-0 -bottom-7 top-0 z-20 rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-current" />}
                {b.kind === 'none' && <span className="absolute inset-x-0 text-center text-sm leading-none" style={{ bottom: `${base}%` }}><NoValue /></span>}
                {b.kind === 'up' && (
                  <span
                    className={`kit-bar absolute inset-x-0 mx-auto max-w-12 rounded-full ${on ? 'kit-bar-on' : ''}`}
                    style={{ bottom: `${b.bottom}%`, height: `max(8px, ${b.height}%)` }}
                  />
                )}
                {lost(data[i].value) && <span className={`kit-bar kit-bar-down absolute inset-x-0 mx-auto h-6 max-w-12 rounded-full ${on ? 'kit-bar-on !bg-transparent' : ''}`} style={{ bottom: `${base}%` }} />}
                {b.kind === 'zero' && !lost(data[i].value) && <span className={`kit-bar absolute inset-x-0 mx-auto h-1 max-w-12 rounded-full ${on ? 'kit-bar-on' : ''}`} style={{ bottom: `${base}%` } as CSSProperties} />}
                {tags && !!data[i].value && <span className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-sm tabular-nums leading-5 ${isMoney(text(data[i].value)) ? 'money' : ''} ${on ? 'font-bold' : ''}`} style={{ bottom: `max(8px, ${b.height}%)` }}>{text(data[i].value)}</span>}
                {!tags && on && (wide || pick.over != null) && <span key={at} className={`kit-bubble absolute z-10 mb-1 whitespace-nowrap rounded-full px-2 text-sm font-bold leading-6 ${edge(i)}`} style={{ bottom: lost(data[i].value) ? `calc(${top}% + 1.5rem)` : `${top}%` }}>{text(data[i].value)}</span>}
              </div>
            )
          })}
        </div>
        <div aria-hidden="true" className={`flex gap-1 ${tags?.includes(2) ? 'h-10' : 'h-5'}`}>
          {data.map((d, i) => (
            <span key={i} className="relative min-w-0 flex-1">
              {shown[i] > 0 && <span className={`absolute whitespace-nowrap text-sm leading-5 ${shown[i] === 2 ? 'top-5' : ''} ${i === at ? 'font-bold' : ''} ${under(i)}`}>{d.label}</span>}
            </span>
          ))}
        </div>
      </div>
      {!onPick && <ul className="sr-only">{data.map((d, i) => <li key={i}>{d.label}: {text(d.value)}</li>)}</ul>}
    </figure>
  )
}
