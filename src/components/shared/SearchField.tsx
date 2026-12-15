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
        className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-background pl-9 pr-4 text-base text-foreground transition-colors placeholder:text-muted-foreground hover:bg-foreground/5 focus:border-foreground sm:text-sm"
      />
    </label>
  )
}

/** The row above a filtered list, on one line: filter tabs on the left; search (as tall as the tabs, 48px) and the
 *  number of results on the right. Only phones too narrow for both stack them. */
export function SearchBar({ count, noun, filters, children, actions }: { count: number; noun: [string, string]; filters?: React.ReactNode; children: React.ReactNode; actions?: React.ReactNode }) {
  // Search on the left, then the filters, then the count and the page's one action on the right.
  return (
    <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="min-w-0 sm:w-72 sm:shrink-0">{children}</div>
      {filters && <div className="min-w-0 sm:flex-1">{filters}</div>}
      <div className="flex items-center gap-3 sm:ml-auto sm:shrink-0">
        <p className="shrink-0 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground tabular-nums">{count}</span> {count === 1 ? noun[0] : noun[1]}
        </p>
        {actions}
      </div>
    </div>
  )
}
