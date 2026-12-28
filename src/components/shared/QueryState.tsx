import type { UseQueryResult } from '@tanstack/react-query'
import { Tray } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { ListSkeleton } from './Skeleton'
import { Unavailable } from './Unavailable'

type Props<T> = {
  query: UseQueryResult<T[]>
  /** Left out: an empty list is drawn by `children` too. */
  emptyTitle?: string
  emptyHint?: string
  /** What to draw while loading; a list outline by default. */
  skeleton?: ReactNode
  children: (rows: T[]) => ReactNode
}

// One place for the loading / error / empty states every list screen needs.
export function QueryList<T>({ query, emptyTitle, emptyHint, skeleton, children }: Props<T>) {
  if (query.isPending) return <>{skeleton ?? <ListSkeleton rows={4} />}</>
  if (query.isLoadingError) return <Unavailable error={query.error} onRetry={() => void query.refetch()} />
  if (query.data.length === 0 && emptyTitle) {
    return (
      <div className="rounded-[var(--radius-lg)] border border-dashed p-6">
        <Tray size={28} className="mb-2 text-muted-foreground" aria-hidden="true" />
        <p className="font-semibold">{emptyTitle}</p>
        {emptyHint && <p className="mt-1 text-sm text-muted-foreground">{emptyHint}</p>}
      </div>
    )
  }
  return <>{children(query.data)}</>
}
