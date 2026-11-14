import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'

type Props<T> = {
  query: UseQueryResult<T[]>
  emptyTitle: string
  emptyHint?: string
  children: (rows: T[]) => ReactNode
}

// One place for the loading / error / empty states every list screen needs.
export function QueryList<T>({ query, emptyTitle, emptyHint, children }: Props<T>) {
  if (query.isPending) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-[var(--radius-lg)] bg-card" />
        ))}
      </div>
    )
  }
  if (query.isError) {
    return (
      <div role="alert" className="rounded-[var(--radius-lg)] border p-5">
        <p className="font-semibold">Couldn't load this.</p>
        <button onClick={() => query.refetch()} className="mt-3 rounded-full border px-5 text-sm">Try again</button>
      </div>
    )
  }
  if (query.data.length === 0) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-dashed p-6">
        <p className="font-semibold">{emptyTitle}</p>
        {emptyHint && <p className="mt-1 text-sm text-muted-foreground">{emptyHint}</p>}
      </div>
    )
  }
  return <>{children(query.data)}</>
}
