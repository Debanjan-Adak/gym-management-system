import type { ReactNode } from 'react'
import { Dropdown, type Option } from './Dropdown'

const chip = (on: boolean) => `flex h-11 min-w-11 items-center justify-center gap-1 whitespace-nowrap rounded-full px-3 lg:px-4 text-base font-bold ${on ? 'bg-accent text-accent-foreground' : 'bg-secondary text-foreground'}`

/** The filters of a list, in view under its search: one tap each, no window to open. The row wraps, so nothing slides sideways. */
export function FilterRow({ children }: { children: ReactNode }) {
  return <div role="group" aria-label="Filters" className="mb-4 flex flex-wrap gap-2">{children}</div>
}

/** A few choices as pills: tap one to filter, tap it again for all. */
export function FilterChips<T extends string>({ value, options, onChange }: { value: T | null; options: { value: T; label: string; count?: number }[]; onChange: (v: T | null) => void }) {
  return options.map((o) => {
    const on = o.value === value
    return <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(on ? null : o.value)} className={chip(on)}>{o.label}{o.count !== undefined && <span className="tabular-nums">{o.count}</span>}</button>
  })
}

/** A longer choice as a pill with a list. Orange once it is changed from its usual value. */
export function FilterPick<T extends string>({ label, value, usual, options, onChange }: { label: string; value: T; usual: T; options: Option<T>[]; onChange: (v: T) => void }) {
  return <div className={chip(value !== usual)}><Dropdown label={label} value={value} options={options} onChange={onChange} /></div>
}
