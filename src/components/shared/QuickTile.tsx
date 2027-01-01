import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { Icon } from '@phosphor-icons/react'
import { TILE_LOADING } from './StatTile'
import { countBadge } from './styles'

/** The row of quick tools. Two by two on a phone, one below the other when the text is set large; on a PC they share the full width, like the tiles on More. */
export function QuickTiles({ label = 'Quick actions', children }: { label?: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(8rem,34%)),1fr))] gap-[var(--tile-gap)] lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
      {children}
    </nav>
  )
}

/** A quick tool: its name on top, a solid icon bottom left, small on a phone and big from lg up. `count` is what is waiting, bottom right. */
export function QuickTile({ to, onClick, label, icon: IconC, count, tone, loading }: {
  label: string; icon: Icon; count?: number; tone?: string; loading?: boolean
} & ({ to: string; onClick?: never } | { to?: never; onClick: () => void })) {
  const cls = `kit-press kit-quick flex h-20 min-w-0 flex-col justify-between rounded-[var(--radius-lg)] p-4 lg:h-32 ${tone ?? 'bg-[var(--tile-ink)]'} ${loading ? TILE_LOADING : ''}`
  const body = (
    <>
      <span className="flex min-h-7 items-center break-words text-base font-bold leading-5">{label}</span>
      <span className="flex items-end justify-between gap-2">
        <IconC size={20} weight="fill" className="kit-icon lg:-ml-1 lg:size-12" aria-hidden="true" />
        {!!count && (
          <span className={`${countBadge} !bg-black !text-white`}>
            <span aria-hidden="true">{count}</span>
            <span className="sr-only">, {count} to review</span>
          </span>
        )}
      </span>
    </>
  )
  return to
    ? <Link to={to} aria-busy={loading} className={cls}>{body}</Link>
    : <button type="button" onClick={onClick} aria-busy={loading} className={`${cls} text-left`}>{body}</button>
}
