import { Check, Minus, Plus, type Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

/** Pick one of a few, all in view: round chips, the picked one filled. For more than about seven use SelectField. */
export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string; Icon?: Icon }[]; onChange: (v: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-2">
      <p aria-hidden="true" className="text-base font-bold">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = o.value === value
          return (
            <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
              className={`ui-btn flex h-11 items-center gap-2 rounded-full px-4 text-base font-bold ${on ? 'bg-accent text-accent-foreground' : 'bg-secondary'}`}>
              {o.Icon && <o.Icon size={20} weight="fill" aria-hidden="true" />}{o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Pick one of two to four big things: a card each, the picked one in its own colour with a tick. */
export function ChoiceCards<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string; tone: string; icon: ReactNode }[]; onChange: (v: T) => void
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-2">
      <p aria-hidden="true" className="text-base font-bold">{label}</p>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length > 3 ? 2 : options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => {
          const on = o.value === value
          return (
            <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
              className={`kit-tone-${on ? o.tone : 'ink'} kit-card kit-openable flex min-h-24 flex-col justify-between gap-2 rounded-[var(--radius-md)] p-3 text-left`}>
              <span className="text-base font-bold leading-5">{o.label}</span>
              <span className="flex w-full items-end justify-between">{o.icon}{on && <Check size={20} weight="bold" aria-hidden="true" />}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** On or off, with what it means right now written under its name. The whole row is the switch. */
export function Toggle({ label, note, on, onChange }: { label: string; note: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-14 w-full items-center justify-between gap-4 text-left">
      <span className="min-w-0"><span className="block text-base font-bold">{label}</span><span className="block text-base text-muted-foreground">{note}</span></span>
      <span aria-hidden="true" className={`flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors duration-[var(--dur-press)] ${on ? 'bg-accent' : 'bg-foreground/20'}`}>
        <span className={`size-6 rounded-full transition-transform duration-[var(--dur-hover)] ease-[var(--ease-bounce)] motion-reduce:transition-none ${on ? 'translate-x-6 bg-black' : 'bg-white'}`} />
      </span>
    </button>
  )
}

/** A small whole number with − and + beside it; it can also be typed. */
export function Counter({ label, value, min = 0, max, onChange }: { label: string; value: number; min?: number; max: number; onChange: (n: number) => void }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, Number.isFinite(n) ? Math.trunc(n) : min)))
  const round = 'kit-press grid size-12 shrink-0 place-items-center rounded-full bg-foreground/10 disabled:opacity-30'
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-base font-bold">{label}</span>
      <div className="flex items-center gap-1">
        <button type="button" aria-label={`Less: ${label}`} disabled={value <= min} onClick={() => set(value - 1)} className={round}><Minus size={20} weight="bold" aria-hidden="true" /></button>
        <input aria-label={label} inputMode="numeric" value={value} onFocus={(e) => e.currentTarget.select()} onChange={(e) => set(Number(e.target.value.replace(/\D/g, '')))}
          className="h-12 w-14 rounded-[var(--radius-md)] bg-transparent text-center text-xl font-black tabular-nums" />
        <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => set(value + 1)} className={round}><Plus size={20} weight="bold" aria-hidden="true" /></button>
      </div>
    </div>
  )
}

/** The save button of a long form: it stays in view at the bottom of the window while the form scrolls. */
export const formFoot = 'sticky -bottom-6 z-10 -mx-4 -mb-6 mt-2 flex flex-col gap-2 border-t bg-background px-4 pb-4 pt-3'
