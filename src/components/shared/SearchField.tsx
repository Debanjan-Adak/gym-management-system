import { MagnifyingGlass } from '@phosphor-icons/react'

/** The one search box: a compact rounded pill with a small glass on the left (16px text on phones so iOS does not
 *  zoom, 14px from tablet up). `className` sizes the outer label (width, margins). */
export function SearchField({ value, onChange, label, placeholder = label, className = '' }: {
  value: string
  onChange: (v: string) => void
  label: string
  placeholder?: string
  className?: string
}) {
  return (
    <label className={`relative block ${className}`}>
      <MagnifyingGlass size={14} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-10 w-full rounded-full border border-[var(--border-strong)] bg-background pl-9 pr-4 text-base text-foreground transition-colors placeholder:text-muted-foreground hover:bg-foreground/5 focus:border-foreground sm:text-sm"
      />
    </label>
  )
}

/** Search on the left, the number of results on the right: the row above a filtered list or table. */
export function SearchBar({ count, noun, children }: { count: number; noun: [string, string]; children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <div className="min-w-0 flex-1 sm:max-w-xs">{children}</div>
      <p className="shrink-0 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground tabular-nums">{count}</span> {count === 1 ? noun[0] : noun[1]}
      </p>
    </div>
  )
}
