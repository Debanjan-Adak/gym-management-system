import { CalendarBlank, CaretLeft, CaretRight } from '@phosphor-icons/react'
import { DateInput, MonthInput } from './DateInput'

const arrow = 'grid size-11 shrink-0 place-items-center rounded-full border border-[var(--border-strong)] bg-secondary text-foreground transition-colors duration-[var(--dur-fast)] hover:bg-foreground hover:text-background disabled:opacity-40 disabled:hover:bg-secondary disabled:hover:text-foreground'

/** The reference's date control: two arrows, then the range in a pill with a calendar icon. Sits at the right end of its
 *  row (ml-auto), after the page's title or view tabs; wraps under them when the row is full. */
export function DateNav({ label, unit, onPrev, onNext, canNext = true, canPrev = true, className = '', pick }: {
  label: string; unit: string; onPrev: () => void; onNext: () => void; canNext?: boolean; canPrev?: boolean; className?: string
  /** Makes the pill a calendar (twelve months when the unit is a month): the date to show chosen, the latest day allowed, and what to do with the day picked. */
  pick?: { value: string; max?: string; min?: string; onPick: (date: string) => void }
}) {
  return (
    <div className={`ml-auto flex max-w-full items-center gap-2 ${className}`}>
      <button type="button" onClick={onPrev} disabled={!canPrev} aria-label={`Previous ${unit}`} className={arrow}><CaretLeft size={18} weight="bold" aria-hidden="true" /></button>
      <button type="button" onClick={onNext} disabled={!canNext} aria-label={`Next ${unit}`} className={arrow}><CaretRight size={18} weight="bold" aria-hidden="true" /></button>
      {pick && unit === 'month' ? (
        <MonthInput value={pick.value} min={pick.min} max={pick.max} display={label} onPick={pick.onPick} className="h-11 min-w-0 rounded-full bg-secondary px-4 text-sm font-semibold hover:bg-foreground/10" />
      ) : pick ? (
        <DateInput value={pick.value} min={pick.min} max={pick.max} display={label} aria-label={`Choose a ${unit}`} onChange={(e) => pick.onPick(e.target.value)}
          className="h-11 min-w-0 rounded-full bg-secondary px-4 text-sm font-semibold hover:bg-foreground/10" />
      ) : (
        <p aria-live="polite" className="inline-flex h-10 min-w-0 items-center gap-2 rounded-full bg-secondary px-4 text-sm font-semibold tabular-nums">
          <CalendarBlank size={18} className="shrink-0" aria-hidden="true" /><span className="truncate">{label}</span>
        </p>
      )}
    </div>
  )
}
