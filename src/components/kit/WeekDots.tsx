import { NoValue } from '@/components/shared/NoValue'
import { Check, X } from '@phosphor-icons/react'

export type DayState = 'done' | 'today' | 'missed' | 'future' | 'closed'

export type WeekDotsProps = {
  /** The days, in order. `day` is the name ("Monday" or "Mon"), different for each; its first letter is shown unless `short` is given. A finished today is 'done'. */
  days: { day: string; state: DayState; short?: string; today?: boolean }[]
  /** Names the strip for screen readers. */
  label?: string
  loading?: boolean
  /** Today's finished circle fills and its check draws (the streak moment). */
  arrive?: boolean
}

const SAID: Record<DayState, string> = { done: 'visited', today: 'today', missed: 'missed', future: 'coming up', closed: 'gym closed' }

/**
 * Day circles with day letters. Each state has its own shape, not only a colour.
 *
 * @example
 * <WeekDots days={[{ day: 'Mon', state: 'done' }, { day: 'Tue', state: 'missed' }, { day: 'Wed', state: 'today' }, ...]} />
 */
export function WeekDots({ days, label = 'This week', loading, arrive }: WeekDotsProps) {
  const list: WeekDotsProps['days'] = loading ? Array.from({ length: days.length || 5 }, (_, i) => ({ day: String(i), state: 'future' as const })) : days
  return (
    <ul aria-label={loading ? `Loading ${label}` : label} aria-busy={loading || undefined} className="flex w-full justify-between gap-1">
      {list.map((d) => (
        <li key={d.day} className="flex min-w-0 max-w-12 flex-1 flex-col items-center gap-2">
          <span aria-hidden="true" className={`h-5 text-sm leading-5 ${d.state === 'today' ? 'font-bold' : ''}`}>{loading ? '' : d.short ?? d.day[0]}</span>
          {arrive && d.today && d.state === 'done' ? (
            <span aria-hidden="true" className="kit-day-today pointer-events-none relative grid aspect-square w-full max-w-10 place-items-center rounded-full">
              <span className="size-2 rounded-full bg-current" />
              <span className="streak-fill" />
              <span className="streak-check absolute inset-0 grid place-items-center text-[var(--kit-mark-fg,var(--accent-fg))]"><Check size={20} weight="bold" /></span>
            </span>
          ) : (
            <span aria-hidden="true" className={`grid aspect-square w-full max-w-10 place-items-center rounded-full ${loading ? 'skeleton' : `kit-day-${d.state}`}`}>
              {!loading && d.state === 'done' && <Check size={20} weight="bold" />}
              {!loading && d.state === 'missed' && <X size={16} weight="bold" />}
              {!loading && d.state === 'closed' && <NoValue className="text-xl" />}
              {!loading && d.state === 'today' && <span className="size-2 rounded-full bg-current" />}
            </span>
          )}
          {!loading && <span className="sr-only">{d.day}: {SAID[d.state]}</span>}
        </li>
      ))}
    </ul>
  )
}
