import { NoValue } from '@/components/shared/NoValue'
import type { CSSProperties } from 'react'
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
  loading?: boolean
}

/**
 * Chunky rounded bars, one highlighted with its value in a bubble, short labels below. Pointing at (or tapping) another bar picks that one. Takes its colours from the Block
 * around it. Negative values hang below the zero line as outlines; a missing value is a dash, never an empty bar.
 *
 * @example
 * <PillBars caption="Net by month" format={inr} data={months.map((m) => ({ label: m.short, value: m.net }))} />
 */
export function PillBars({ data, caption, format = String, highlight, size = 'md', loading }: PillBarsProps) {
  const pick = usePick()
  const height = size === 'lg' ? 'h-44' : 'h-32'
  if (loading) return <div role="status" aria-busy="true" aria-label={`Loading ${caption}`} className="flex flex-col gap-2 pt-8"><div className={`skeleton rounded-[var(--radius-md)] ${height}`} /><div className="h-5" /></div>
  const values = data.map((d) => d.value)
  const at = pick.over ?? highlight ?? values.reduce<number>((last, v, i) => (v == null ? last : i), -1)
  const { base, bars } = pillBars(values)
  const shown = shownLabels(data.length, at)
  const text = (v: number | null | undefined) => (v == null ? 'no data' : format(v))
  const edge = (i: number) => (data.length > 2 && i === 0 ? 'left-0' : data.length > 2 && i === data.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2')
  return (
    <figure aria-label={caption} className="relative m-0 min-w-0" {...pick.chart}>
      <div aria-hidden="true" className="flex flex-col gap-2 pt-8">
        <div className={`flex items-stretch gap-1 ${height}`}>
          {bars.map((b, i) => {
            const on = i === at && b.kind !== 'none'
            // The bubble sits on top of the bar, or on the zero line for a bar that hangs down.
            const top = b.kind === 'up' ? b.bottom + b.height : base
            return (
              <div key={i} {...pick.column(i)} className="kit-col relative min-w-0 flex-1" style={{ '--i': i } as CSSProperties}>
                {b.kind === 'none' && <span className="absolute inset-x-0 text-center text-sm leading-none" style={{ bottom: `${base}%` }}><NoValue /></span>}
                {(b.kind === 'up' || b.kind === 'down') && (
                  <span
                    className={`kit-bar absolute inset-x-0 mx-auto max-w-12 rounded-full ${b.kind === 'down' ? 'kit-bar-down' : ''} ${on ? 'kit-bar-on' : ''}`}
                    style={{ bottom: `${b.bottom}%`, height: `max(8px, ${b.height}%)` }}
                  />
                )}
                {b.kind === 'zero' && <span className={`kit-bar absolute inset-x-0 mx-auto h-1 max-w-12 rounded-full ${on ? 'kit-bar-on' : ''}`} style={{ bottom: `${base}%` } as CSSProperties} />}
                {on && <span key={at} className={`kit-bubble absolute z-10 mb-1 whitespace-nowrap rounded-full px-2 text-sm font-bold leading-6 ${edge(i)}`} style={{ bottom: `${top}%` }}>{text(data[i].value)}</span>}
              </div>
            )
          })}
        </div>
        <div className="flex h-5 gap-1">
          {data.map((d, i) => (
            <span key={i} className="relative min-w-0 flex-1">
              {shown[i] && <span className={`absolute whitespace-nowrap text-sm leading-5 ${i === at ? 'font-bold' : ''} ${edge(i)}`}>{d.label}</span>}
            </span>
          ))}
        </div>
      </div>
      <ul className="sr-only">{data.map((d, i) => <li key={i}>{d.label}: {text(d.value)}</li>)}</ul>
    </figure>
  )
}
