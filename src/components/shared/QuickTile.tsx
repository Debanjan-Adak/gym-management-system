import { Link } from 'react-router'
import type { Icon } from '@phosphor-icons/react'
import { TILE, TILE_LOADING } from './StatTile'
import { countBadge } from './styles'

/** A small quick tool: label on top, one icon under it. `count` is what is waiting, shown as a round badge beside the icon. */
export function QuickTile({ to, label, icon: IconC, count, tone, loading }: { to: string; label: string; icon: Icon; count?: number; tone?: string; loading?: boolean }) {
  return (
    // min-h-24! beats the dashboard tiles' shared minimum height.
    <Link to={to} aria-busy={loading} className={`${TILE} min-h-24! justify-between gap-2 ${tone ?? ''} ${loading ? TILE_LOADING : ''}`}>
      <p className="break-words text-base font-extrabold leading-tight">{label}</p>
      <div className="flex items-end justify-between gap-2">
        <IconC size={32} weight="fill" aria-hidden="true" className={tone ? '' : 'text-[var(--success)]'} />
        {!!count && (
          <span className={countBadge}>
            <span aria-hidden="true">{count}</span>
            <span className="sr-only">, {count} to review</span>
          </span>
        )}
      </div>
    </Link>
  )
}
