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

/** One list row in outline, sized like ListItem: 44px round avatar, a name line with a tag on the right, a date line. */
export function RowCardSkeleton({ i = 0 }: { i?: number }) {
  return (
    <li aria-hidden="true" className="flex gap-3 py-4">
      <Block className="size-11 shrink-0 rounded-full" i={i} />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 pt-0.5">
        <div className="flex items-center justify-between gap-2">
          <Block className="h-4 w-40 max-w-[60%] rounded-md" i={i} />
          <Block className="h-6 w-16 shrink-0 rounded-full" i={i + 1} />
        </div>
        <Block className="h-3 w-32 max-w-full rounded-md" i={i + 1} />
      </div>
    </li>
  )
}

/** A list in outline: the same single card with dashed dividers as ListCard, optionally with its title row. */
export function ListSkeleton({ rows = 4, label = 'Loading', header = false }: { rows?: number; label?: string; header?: boolean }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="rounded-[var(--radius-lg)] border bg-card px-4 lg:px-6">
      {header && (
        <div aria-hidden="true" className="flex min-h-10 items-center justify-between border-b border-dashed border-border pb-4 pt-4 lg:pt-5">
          <div className="space-y-2">
            <Block className="h-4 w-28 rounded-md" />
            <Block className="h-3 w-36 rounded-md" i={1} />
          </div>
          <Block className="size-10 rounded-full" />
        </div>
      )}
      <ul className="divide-y divide-dashed divide-border">
        {Array.from({ length: rows }, (_, i) => (
          <RowCardSkeleton key={i} i={i} />
        ))}
      </ul>
    </div>
  )
}

/** One stat tile in outline, built on the real tile: 24px label row, number zone at the bottom, 48px footer. */
export function StatTileSkeleton({ i = 0, className = '' }: { i?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={`tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5 ${className}`}>
      <div className="flex h-6 items-center"><Block className="h-4 w-28 rounded-md" i={i} /></div>
      <div className="mt-auto flex h-[5.5rem] items-end pt-4 lg:h-[7rem]"><Block className="h-12 w-24 rounded-[var(--radius-md)] lg:h-16 lg:w-32" i={i + 1} /></div>
      <div className="mt-2 flex h-12 items-start"><div className="flex h-6 items-center"><Block className="h-3 w-24 rounded-md" i={i + 2} /></div></div>
    </div>
  )
}

/** A grid of stat tiles in outline. Same 2-column grid and tile anatomy as the real tiles. */
export function StatGridSkeleton({ tiles = 8, label = 'Loading' }: { tiles?: number; label?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      {Array.from({ length: tiles }, (_, i) => (
        <StatTileSkeleton key={i} i={i} />
      ))}
    </div>
  )
}

/** Whole-page outline before a screen's code arrives: the same page column and title size as the layouts, then a list. */
export function PageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="mx-auto max-w-3xl px-4 pt-4 lg:max-w-7xl lg:px-12 lg:pt-10">
      <Block className="mb-4 h-10 w-48 rounded-md" />
      <ListSkeleton rows={5} />
    </div>
  )
}
