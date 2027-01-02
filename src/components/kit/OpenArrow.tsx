import { ArrowUpRight } from '@phosphor-icons/react'

/** The corner arrow on a tile that opens something: a solid circle in the tile's text colour, the arrow in the tile's own.
 *  Only a sign, as the whole tile is the link. Its 2px negative margins keep a 28px title row as it was and leave it
 *  the same distance, 14px, from the top and right edge of a tile with 16px padding. */
export function OpenArrow({ className = '' }: { className?: string }) {
  return (
    <span className={`kit-go ${className}`} aria-hidden="true">
      <ArrowUpRight size={16} weight="bold" />
    </span>
  )
}
