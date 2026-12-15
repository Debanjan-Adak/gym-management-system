import { Link } from 'react-router'
import type { Icon } from '@phosphor-icons/react'
import { TILE, TILE_LABEL, TILE_LOADING, TileFoot, TILE_NOTE } from './StatTile'

/** A quick tool in the Overview's own tile format: label on top, a large icon, one line under it. `count` is what is waiting;
 *  a tile with something waiting takes its attention colour (orange for sign-ups, red for complaints). */
export function QuickTile({ to, label, icon: IconC, note, tone, loading }: { to: string; label: string; icon: Icon; note: string; tone?: string; loading?: boolean }) {
  return (
    <Link to={to} aria-busy={loading} className={`${TILE} ${tone ?? ''} ${loading ? TILE_LOADING : ''}`}>
      <p className={TILE_LABEL}>{label}</p>
      <div className="mt-auto flex h-[4.5rem] items-end pt-3 lg:h-[5.5rem]">
        <IconC size={56} weight="fill" aria-hidden="true" className={tone ? '' : 'text-[var(--success)]'} />
      </div>
      <TileFoot><p className={TILE_NOTE}>{loading ? '' : note}</p></TileFoot>
    </Link>
  )
}
