import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Figure } from './Figure'

/**
 * The one stat tile used on every page. Top to bottom: a 24px label row (with an optional control on the right),
 * the number zone (Figure: counts 64-96px, money and durations shrink to fit), and a fixed 48px footer whose
 * first line sits on one 24px row. Same padding, radius and border everywhere, so tiles line up across pages.
 */
export const TILE = 'tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4'
// Text inside tiles has fixed sizes (not the app-wide text-sm/text-xs, which were raised): a tile never reflows.
export const TILE_LABEL = 'flex min-h-6 min-w-0 items-center text-[0.8125rem] font-extrabold leading-tight lg:text-[1rem]'
// Wraps to a second line rather than being cut; TileFoot keeps room for two.
export const TILE_NOTE = 'line-clamp-2 leading-5 text-[0.9375rem] font-semibold text-[var(--text-muted)]'
/** Add to any tile while its data loads: the whole tile becomes one placeholder. */
export const TILE_LOADING = 'skeleton tile-loading'
/** Tile colours: the member home's shades only, each with one job, used the same way on every page.
 *  paper   = people (active members, clients, summary strips)
 *  success = Payments revenue (owner pick), live or coming (coming today, sessions today)
 *  accent  = Overview net revenue and Payments expenses (owner picks), and anything that needs you now
 *            (requests to review, drafts) only while there is something to do
 *  yellow  = equipment (the louder yellow, owner pick)
 *  sand    = renewals (plans ending)
 *  red     = open complaints (the busy tile's "full" red), only when there are any
 *  The busy level keeps its own fills. Everything else is a dark tile. Text on a fill uses that fill's own pair. */
export const FILLED = 'border-transparent [&_p]:text-current [&_p_span]:text-current hover:brightness-105 [--skeleton-glint:rgb(255_255_255/0.4)]'
export const TONE = {
  paper: `${FILLED} bg-[var(--ref-blue)]! text-[var(--occ-fg)]`,
  sand: `${FILLED} bg-[var(--ref-pink)]! text-[var(--occ-fg)]`,
  success: `${FILLED} bg-[var(--ref-blue)]! text-[var(--occ-fg)]`,
  accent: `${FILLED} bg-accent! text-accent-foreground`,
  coral: `${FILLED} bg-[var(--ref-orange)]! text-[var(--occ-fg)]`,
  red: `${FILLED} bg-[var(--occ-full-bg)]! text-[var(--occ-fg)]`,
  yellow: `${FILLED} bg-[var(--ref-yellow)]! text-[var(--occ-fg)]`,
  blue: `${FILLED} bg-[var(--ref-blue)]! text-[var(--occ-fg)]`,
  lilac: `${FILLED} bg-[var(--ref-lilac)]! text-[var(--occ-fg)]`,
  lime: `${FILLED} bg-[var(--ref-yellow)]! text-[var(--occ-fg)]`,
  cyan: `${FILLED} bg-[var(--ref-blue)]! text-[var(--occ-fg)]`,
  refOrange: `${FILLED} bg-[var(--ref-orange)]! text-[var(--occ-fg)]`,
  refLilac: `${FILLED} bg-[var(--ref-lilac)]! text-[var(--occ-fg)]`,
  refPink: `${FILLED} bg-[var(--ref-pink)]! text-[var(--occ-fg)]`,
  refYellow: `${FILLED} bg-[var(--ref-yellow)]! text-[var(--occ-fg)]`,
  refBlue: `${FILLED} bg-[var(--ref-blue)]! text-[var(--occ-fg)]`,
  refBrown: `${FILLED} bg-[var(--ref-brown)]! text-[var(--occ-fg)]`,
  duskCoral: `${FILLED} bg-[var(--dusk-coral)]! text-[var(--dusk-fg)]`,
  duskLilac: `${FILLED} bg-[var(--dusk-lilac)]! text-[var(--dusk-fg)]`,
  duskMauve: `${FILLED} bg-[var(--dusk-mauve)]! text-[var(--dusk-fg)]`,
  duskBrown: `${FILLED} bg-[var(--dusk-brown)]! text-[var(--dusk-fg)]`,
  duskOlive: `${FILLED} bg-[var(--dusk-olive)]! text-[var(--dusk-fg)]`,
  duskSteel: `${FILLED} bg-[var(--dusk-steel)]! text-[var(--dusk-fg)]`,
  duskGreen: `${FILLED} bg-[var(--dusk-green)]! text-[var(--dusk-fg)]`,
} as const

export function TileFoot({ children }: { children?: ReactNode }) {
  return <div className="mt-2 h-12 [&>p:first-child]:leading-6">{children}</div>
}

export function StatTile({
  label, value, note, to, aside, fit, onOpen, open, loading, extra, chart, chartOnPhone, className = '',
}: {
  loading?: boolean; label: string; value: string; note?: ReactNode; to?: string; aside?: ReactNode; fit?: string; onOpen?: () => void; open?: boolean; className?: string
  /** A small visual shown only while the tile is widened under the pointer (a .tile-panel, see lib/hover-grid.ts). */
  extra?: ReactNode
  /** A small chart beside the figure, always on (TileCharts). 96px wide; on phones only when `chartOnPhone`. */
  chart?: ReactNode
  chartOnPhone?: boolean
}) {
  const body = (
    <>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <p className={TILE_LABEL}>{label}</p>
        {aside}
      </div>
      {chart ? (
        // The figure gets the room the chart leaves (reserve), so a long number shrinks instead of running under it.
        <div className="relative mt-auto">
          <Figure value={value} fit={fit} loading={loading} reserve={chartOnPhone || (typeof window !== 'undefined' && window.innerWidth >= 640) ? 108 : 0} />
          <div className={`absolute bottom-0 right-0 ${chartOnPhone ? '' : 'max-sm:hidden'}`}>{chart}</div>
        </div>
      ) : <Figure value={value} fit={fit} loading={loading} />}
      <TileFoot>{note != null && note !== '' && <p className={TILE_NOTE}>{note}</p>}</TileFoot>
      {extra}
    </>
  )
  if (loading) return <div role="status" aria-busy="true" aria-label={`Loading ${label}`} className={`${TILE} ${TILE_LOADING} ${className}`}>{body}</div>
  const cls = `${TILE} ${extra ? 'relative' : ''} ${to ? 'hover:bg-foreground/5' : ''} ${className}`
  if (onOpen) {
    return <button type="button" onClick={onOpen} aria-pressed={open} className={`${cls} text-left hover:bg-foreground/5 ${open ? 'border-foreground' : ''}`}>{body}</button>
  }
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>
}
