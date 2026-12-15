import { CalendarBlank, CaretLeft, CaretRight } from '@phosphor-icons/react'

const arrow = 'grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-strong)] bg-secondary text-foreground transition-colors duration-200 hover:bg-foreground hover:text-background disabled:opacity-40 disabled:hover:bg-secondary disabled:hover:text-foreground'

/** The reference's date control: two arrows, then the range in a pill with a calendar icon. Sits at the right end of its
 *  row (ml-auto), after the page's title or view tabs; wraps under them when the row is full. */
export function DateNav({ label, unit, onPrev, onNext, canNext = true, canPrev = true, className = '' }: {
  label: string; unit: string; onPrev: () => void; onNext: () => void; canNext?: boolean; canPrev?: boolean; className?: string
}) {
  return (
    <div className={`ml-auto flex max-w-full items-center gap-2 ${className}`}>
      <button type="button" onClick={onPrev} disabled={!canPrev} aria-label={`Previous ${unit}`} className={arrow}><CaretLeft size={18} weight="bold" aria-hidden="true" /></button>
      <button type="button" onClick={onNext} disabled={!canNext} aria-label={`Next ${unit}`} className={arrow}><CaretRight size={18} weight="bold" aria-hidden="true" /></button>
      <p aria-live="polite" className="inline-flex h-10 min-w-0 items-center gap-2 rounded-full bg-secondary px-4 text-sm font-semibold tabular-nums">
        <CalendarBlank size={18} className="shrink-0" aria-hidden="true" /><span className="truncate">{label}</span>
      </p>
    </div>
  )
}
