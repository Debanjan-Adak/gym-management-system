import { MagnifyingGlass } from '@phosphor-icons/react'

/** The one search box: a rounded pill with the glass on the left. `className` sizes the outer label (width, margins). */
export function SearchField({ value, onChange, label, placeholder = label, className = '' }: {
  value: string
  onChange: (v: string) => void
  label: string
  placeholder?: string
  className?: string
}) {
  return (
    <label className={`relative block ${className}`}>
      <MagnifyingGlass size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-background pl-11 pr-4 text-base text-foreground transition-colors hover:bg-foreground/5 focus:border-foreground"
      />
    </label>
  )
}
