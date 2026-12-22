import type { CSSProperties } from 'react'
import { DotText } from '@/components/shared/Figure'
import { figureEms, ringArc } from './geometry'

export type RingProps = {
  value: number | null | undefined
  /** The goal. Default 100. */
  max?: number
  /** Names the ring for screen readers: "Calories". */
  label: string
  /** The figure in the middle. Default the percent. */
  center?: string
  /** A short line under the figure: "of 1,850". */
  sub?: string
  /** md 128px, lg 176px. */
  size?: 'md' | 'lg'
  loading?: boolean
}

const R = 42
const C = 2 * Math.PI * R

/**
 * A thick progress ring with the figure in the middle. Past 100% the ring is full, a thin inner arc shows the extra,
 * and the figure stays the true one.
 *
 * @example
 * <Ring label="Calories" value={1652} max={1850} center="1,652" sub="of 1,850" />
 */
export function Ring({ value, max = 100, label, center, sub, size = 'md', loading }: RingProps) {
  const box = size === 'lg' ? 'size-44' : 'size-32'
  if (loading) return <div role="status" aria-busy="true" aria-label={`Loading ${label}`} className={`skeleton mx-auto rounded-full ${box}`} />
  const a = ringArc(value, max)
  const figure = center ?? (a.percent === null ? '–' : `${a.percent}%`)
  const arc = (r: number, part: number, width: number, cls: string) => (
    <circle cx={50} cy={50} r={r} fill="none" strokeWidth={width} strokeLinecap="round" className={cls} strokeDasharray={`${part * 2 * Math.PI * r} ${C}`} />
  )
  return (
    <div role="img" aria-label={`${label}: ${figure}${sub ? ` ${sub}` : ''}${a.percent !== null && center ? `, ${a.percent}%` : ''}`} className={`relative mx-auto shrink-0 ${box}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true" className="size-full -rotate-90">
        <circle cx={50} cy={50} r={R} fill="none" strokeWidth={12} className="kit-ring-track" />
        {a.fraction > 0 && arc(R, a.fraction, 12, 'kit-ring-arc')}
        {a.extra > 0 && arc(31, a.extra, 4, 'kit-ring-arc')}
      </svg>
      <div aria-hidden="true" className="kit-ring-hole absolute inset-0 flex flex-col items-center justify-center text-center">
        <p className="dot-num" style={{ '--fig-ems': figureEms(figure) } as CSSProperties}><DotText value={figure} /></p>
        {sub && <p className="mt-2 max-w-[70%] truncate text-sm leading-5">{sub}</p>}
      </div>
    </div>
  )
}
