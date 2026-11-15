import type { CSSProperties } from 'react'

// Loading placeholders. The idea (from the pulse-rooms ListPageSkeleton): draw the page's real frame, with the
// real title, and fill the body with placeholders sized like the real content, so nothing shifts when data arrives.
// Placeholders are hidden from screen readers; the container carries aria-busy and a label instead.

/** One placeholder shape. `i` staggers the sweep so a column of them ripples. */
export function Block({ className = '', i = 0, style }: { className?: string; i?: number; style?: CSSProperties }) {
  return <div aria-hidden="true" className={`skeleton ${className}`} style={{ animationDelay: `${i * 90}ms`, ...style }} />
}

/** Drop-in for a single loading card or tile. Pass the same height and radius as the real thing. */
export function SkeletonCard({ className = 'h-24 rounded-[var(--radius-lg)]', label = 'Loading', i = 0 }: { className?: string; label?: string; i?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <Block className={className} i={i} />
    </div>
  )
}

/** One list row in outline: the same 76px bordered card as a real row (title, a second line, a status chip). */
export function RowCardSkeleton({ i = 0 }: { i?: number }) {
  return (
    <li aria-hidden="true" className="flex h-[76px] items-center justify-between gap-3 rounded-[var(--radius-lg)] border bg-card p-4">
      <div className="min-w-0 flex-1 space-y-2.5">
        <Block className="h-4 w-40 max-w-full rounded-md" i={i} />
        <Block className="h-3 w-56 max-w-full rounded-md" i={i + 1} />
      </div>
      <Block className="h-6 w-16 shrink-0 rounded-full" i={i} />
    </li>
  )
}

/** A list of row outlines, for any screen that lists cards. */
export function ListSkeleton({ rows = 4, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <ul aria-busy="true" aria-label={label} className="flex flex-col gap-[var(--tile-gap)]">
      {Array.from({ length: rows }, (_, i) => (
        <RowCardSkeleton key={i} i={i} />
      ))}
    </ul>
  )
}

/** A grid of stat tiles in outline (the owner overview). Same 2-column grid and tile size as the real tiles. */
export function StatGridSkeleton({ tiles = 8, label = 'Loading' }: { tiles?: number; label?: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      {Array.from({ length: tiles }, (_, i) => (
        <div key={i} aria-hidden="true" className="tile rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <Block className="h-4 w-24 rounded-md" i={i} />
          <Block className="mt-3 h-9 w-16 rounded-md" i={i + 1} />
          <Block className="mt-3 h-3 w-28 max-w-full rounded-md" i={i + 2} />
        </div>
      ))}
    </div>
  )
}

/** Whole-page outline for the moment before a screen's code has arrived: a title bar and a few rows. */
export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="mx-auto max-w-md px-4 pt-4">
      <Block className="h-10 w-44 rounded-md" />
      <div className="mt-6">
        <ListSkeleton rows={4} />
      </div>
    </div>
  )
}
