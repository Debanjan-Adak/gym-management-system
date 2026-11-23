/**
 * Activity card, adapted from kokonutui's ActivityCard (MIT) to this app: real SVG rings instead of a clipped border,
 * the app's tokens and dot font, Phosphor icons, React Router instead of next/link, and no goals list (the app has
 * no goals data, and it never shows made-up rows).
 */
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface RingMetric {
  label: string
  /** What the ring counts, e.g. 3. */
  value: number
  /** The ring's natural maximum, e.g. 7 days. */
  max: number
  /** Shown after the value, e.g. "/7". */
  unit?: string
  /** A colour token name, e.g. "--occ-low-bg". */
  tone: string
  /** A short line under the label. */
  note?: string
}

const R = 40
const C = 2 * Math.PI * R

/** One progress ring with its number inside in the dot font. The ring is decoration; the number and label carry it. */
function Ring({ m }: { m: RingMetric }) {
  const share = m.max > 0 ? Math.min(1, m.value / m.max) : 0
  return (
    <figure className="flex flex-col items-center">
      <div className="relative size-28">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r={R} fill="none" stroke="var(--border)" strokeWidth="9" />
          {share > 0 && <circle
            cx="50"
            cy="50"
            r={R}
            fill="none"
            stroke={`var(${m.tone})`}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${C * share} ${C}`}
            className="transition-[stroke-dasharray] duration-500 ease-out motion-reduce:transition-none"
          />}
        </svg>
        <span className="absolute inset-0 grid place-items-center">
          {/* One figure size for the whole card (36px), units at 0.4 of it like every tile. */}
          <span className="dot-num whitespace-nowrap text-4xl">
            {m.value}
            {m.unit && <span className="fig-unit">{m.unit}</span>}
          </span>
        </span>
      </div>
      <figcaption className="mt-2 text-center text-sm font-semibold leading-tight">{m.label}</figcaption>
      {m.note && <p className="text-center text-xs text-muted-foreground">{m.note}</p>}
    </figure>
  )
}

export function ActivityCard({
  title,
  subtitle,
  metrics,
  children,
  footer,
  className,
}: {
  title: string
  subtitle?: string
  metrics: RingMetric[]
  /** Anything under the rings (a week strip, a figure). */
  children?: ReactNode
  footer?: ReactNode
  className?: string
}) {
  return (
    <section aria-label={title} className={cn('rounded-[var(--radius-lg)] border bg-card p-5 lg:p-6', className)}>
      <h2 className="text-lg font-extrabold">{title}</h2>
      {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      <div className="mt-5 grid grid-cols-2 gap-4">
        {metrics.map((m) => <Ring key={m.label} m={m} />)}
      </div>
      {children}
      {footer && <div className="mt-5 border-t border-dashed pt-4">{footer}</div>}
    </section>
  )
}
