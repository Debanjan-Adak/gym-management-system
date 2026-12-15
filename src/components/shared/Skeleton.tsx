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
      <div className="flex min-w-0 flex-1 flex-col gap-3 pt-0.5">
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

/** One stat tile while loading: a single block the size of the tile. */
export function StatTileSkeleton({ i = 0, className = '' }: { i?: number; className?: string }) {
  // The whole tile is the placeholder (owner request): same box and minimum height as a real tile, one sweep across it.
  return <div aria-hidden="true" className={`tile skeleton rounded-[var(--radius-lg)] ${className}`} style={{ animationDelay: `${i * 90}ms` }} />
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

/** A data table in outline: the toolbar (search, two pills, add button), the framed table with its header and rows,
 *  and the paging line. Same frame and row height as DataTable, so the table does not jump when it loads. */
export function TableSkeleton({ rows = 8, cols = 5, toolbar = true, phoneList = false, label = 'Loading' }: { rows?: number; cols?: number; toolbar?: boolean; /** Phones show a card list, not a table. */ phoneList?: boolean; label?: string }) {
  return (
    <>
      {phoneList && <div className="lg:hidden"><ListSkeleton rows={5} label={label} /></div>}
    <div role="status" aria-busy="true" aria-label={label} className={phoneList ? 'max-lg:hidden' : ''}>
      {toolbar && (
        <div aria-hidden="true" className="mb-4 flex flex-wrap items-center gap-3">
          <Block className="h-11 w-full rounded-full sm:w-72" />
          <Block className="h-11 w-28 rounded-full" i={1} />
          <Block className="h-11 w-24 rounded-full" i={2} />
          <Block className="ml-auto size-12 rounded-full" i={3} />
        </div>
      )}
      <div aria-hidden="true" className="overflow-hidden rounded-lg border border-border bg-background">
        <div className="flex items-center gap-6 border-b border-border px-4 py-4">
          {Array.from({ length: cols }, (_, c) => <Block key={c} className={`h-4 rounded-md ${c === 0 ? 'w-32' : 'w-16'}`} i={c} />)}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="flex items-center gap-6 border-b border-border px-4 py-3.5 last:border-b-0">
            {Array.from({ length: cols }, (_, c) => <Block key={c} className={`h-4 rounded-md ${c === 0 ? 'w-32' : 'w-16'}`} i={r + c} />)}
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mt-4 flex items-center justify-between">
        <Block className="h-10 w-40 rounded-full" />
        <Block className="h-10 w-48 rounded-full" i={1} />
      </div>
    </div>
    </>
  )
}

/** A form page in outline: labelled fields on the left and, from desktop, the preview card in the right slot. */
export function FormSkeleton({ fields = 4, preview = true, title = true, label = 'Loading' }: { fields?: number; preview?: boolean; title?: boolean; label?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      {title && <Block className="mb-6 h-10 w-56 rounded-md" />}
      <div className={preview ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]' : ''}>
      <div aria-hidden="true" className="flex max-w-xl flex-col gap-5">
        {Array.from({ length: fields }, (_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Block className="h-4 w-28 rounded-md" i={i} />
            <Block className="h-12 w-full rounded-full" i={i + 1} />
          </div>
        ))}
        <Block className="h-12 w-40 rounded-full" i={fields} />
      </div>
      {preview && <Block className="hidden h-72 rounded-[var(--radius-lg)] lg:block" i={2} />}
      </div>
    </div>
  )
}
