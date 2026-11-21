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
export const TILE_NOTE = 'text-xs text-[var(--text-faint)] lg:text-sm'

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
  const cls = `${TILE} ${to ? 'transition-colors hover:bg-foreground/5' : ''} ${className}`
  if (onOpen) {
    return <button type="button" onClick={onOpen} aria-pressed={open} className={`${cls} text-left hover:bg-foreground/5 ${open ? 'border-foreground' : ''}`}>{body}</button>
  }
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>
}
