import type { ReactNode } from 'react'
import { toneOf } from './StatusTag'
import { Dropdown, type Option } from './Dropdown'

const chip = (on: boolean) => `flex h-11 min-w-max items-center justify-center gap-1 whitespace-nowrap rounded-full px-3 lg:px-4 text-base font-bold ${on ? 'bg-accent text-accent-foreground' : 'kit-pill'}`

/** The soft tile colours for a choice that is a state: green for good, yellow for waiting, red for failed, blue for frozen. */
const STATE = { good: 'bg-[var(--occ-low-bg)]', warn: 'bg-[var(--ref-yellow)]', bad: 'bg-[var(--ref-red)]', info: 'bg-[var(--ref-blue)]' }
/** A picked state keeps its colour and gains a ring; orange would hide which state it is. */
const stateChip = (tone: keyof typeof STATE, on: boolean) => `${STATE[tone]} flex h-11 min-w-max items-center justify-center gap-1 whitespace-nowrap rounded-full px-3 lg:px-4 text-base font-bold text-[var(--occ-fg)] ${on ? 'ring-2 ring-foreground ring-offset-2 ring-offset-background' : ''}`

/** The filters of a list, each in its own colour, orange once picked, in view under its search: one tap each, no window to open. The row wraps, so nothing slides sideways. */
export function FilterRow({ children }: { children: ReactNode }) {
  return <div role="group" aria-label="Filters" className="kit-filters mb-4 flex flex-wrap gap-2">{children}</div>
}

/** A few choices as pills: tap one to filter, tap it again for all. */
export function FilterChips<T extends string>({ value, options, onChange, status = false }: { /** The choices are states, so each pill wears its state’s soft colour. A grey state has none and is a plain filter pill. */ status?: boolean; value: T | null; options: { value: T; label: string; count?: number }[]; onChange: (v: T | null) => void }) {
  return options.map((o) => {
    const on = o.value === value
    const tone = status ? toneOf(o.label) : 'neutral'
    return <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(on ? null : o.value)} className={tone === 'neutral' ? chip(on) : stateChip(tone, on)}>{o.label}{o.count !== undefined && <span className="tabular-nums">{o.count}</span>}</button>
  })
}

/** A longer choice as a pill with a list. Orange once it is changed from its usual value. */
export function FilterPick<T extends string>({ label, value, usual, options, onChange }: { label: string; value: T; usual: T; options: Option<T>[]; onChange: (v: T) => void }) {
  return <div className={chip(value !== usual)}><Dropdown label={label} value={value} options={options} onChange={onChange} /></div>
}
