import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Figure } from './Figure'

/**
 * The one stat tile used on every page. Top to bottom: a 24px label row (with an optional control on the right),
 * the number zone (Figure: counts 64-96px, money and durations shrink to fit), and a fixed 48px footer whose
 * first line sits on one 24px row. Same padding, radius and border everywhere, so tiles line up across pages.
 */
export const TILE = 'tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5'
export const TILE_LABEL = 'flex h-6 items-center text-sm font-extrabold leading-none lg:text-base'
export const TILE_NOTE = 'text-sm text-[var(--text-muted)]'
/** Add to any tile while its data loads: the whole tile becomes one placeholder. */
export const TILE_LOADING = 'skeleton tile-loading'
/** Solid colour tiles (owner overview). Black text throughout: notes and their inner spans drop the faint grey. */
const FILLED = 'border-transparent text-[var(--occ-fg)] [&_p]:text-current [&_p_span]:text-current hover:brightness-105 [--skeleton-glint:rgb(255_255_255/0.4)]'
export const TONE = {
  green: `${FILLED} bg-[var(--tile-green)]!`,
  yellow: `${FILLED} bg-[var(--tile-yellow)]!`,
  blue: `${FILLED} bg-[var(--tile-blue)]!`,
  orange: `${FILLED} bg-[var(--tile-orange)]!`,
  sand: `${FILLED} bg-tile-sand!`,
  red: `${FILLED} bg-[var(--tile-red)]!`,
} as const

export function TileFoot({ children }: { children?: ReactNode }) {
  return <div className="mt-2 h-12 [&>p:first-child]:flex [&>p:first-child]:min-h-6 [&>p:first-child]:items-center [&>p:first-child]:leading-snug">{children}</div>
}

export function StatTile({
  label, value, note, to, aside, fit, onOpen, open, loading, className = '',
}: { loading?: boolean; label: string; value: string; note?: ReactNode; to?: string; aside?: ReactNode; fit?: string; onOpen?: () => void; open?: boolean; className?: string }) {
  const body = (
    <>
      <div className="flex h-6 items-center justify-between gap-2">
        <p className={TILE_LABEL}>{label}</p>
        {aside}
      </div>
      <Figure value={value} fit={fit} loading={loading} />
      <TileFoot>{note != null && note !== '' && <p className={TILE_NOTE}>{note}</p>}</TileFoot>
    </>
  )
  if (loading) return <div role="status" aria-busy="true" aria-label={`Loading ${label}`} className={`${TILE} ${TILE_LOADING} ${className}`}>{body}</div>
  const cls = `${TILE} ${to ? 'transition-colors hover:bg-foreground/5' : ''} ${className}`
  if (onOpen) {
    return <button type="button" onClick={onOpen} aria-pressed={open} className={`${cls} text-left hover:bg-foreground/5 ${open ? 'border-foreground' : ''}`}>{body}</button>
  }
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>
}
