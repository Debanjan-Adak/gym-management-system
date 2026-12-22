import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Icon } from '@phosphor-icons/react'
import { TILE_LOADING } from './StatTile'
import { countBadge } from './styles'

/** The row of quick tools. Squares keep their size on every screen: on a phone the row slides sideways, on a PC they sit
 *  together on the left instead of stretching. */
export function QuickTiles({ label = 'Quick actions', children }: { label?: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="-mx-4 flex snap-x scroll-px-4 gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:px-0">
      {children}
    </nav>
  )
}

/** A quick tool: a small rounded square with its name top left and a solid icon bottom left. `count` is what is waiting. */
export function QuickTile({ to, label, icon: IconC, count, tone, loading }: { to: string; label: string; icon: Icon; count?: number; tone?: string; loading?: boolean }) {
  return (
    <Link to={to} aria-busy={loading} className={`kit-press flex size-34 shrink-0 snap-start flex-col justify-between rounded-[28%] p-4 [corner-shape:squircle] ${tone ?? 'bg-[var(--tile-ink)]'} ${loading ? TILE_LOADING : ''}`}>
      <span className="break-words text-base font-bold leading-5">{label}</span>
      <span className="flex items-end justify-between gap-2">
        <IconC size={40} weight="fill" aria-hidden="true" />
        {!!count && (
          <span className={countBadge}>
            <span aria-hidden="true">{count}</span>
            <span className="sr-only">, {count} to review</span>
          </span>
        )}
      </span>
    </Link>
  )
}
