import { ArrowDownRight, ArrowUpRight, Minus } from '@phosphor-icons/react'

/** A change: the arrow and its number or words, both green when good, red when bad and the tile's own text colour when
 *  level, with no badge around them. `lowIsGood` swaps the colour, not the arrow. `label` is the whole sentence, read by
 *  screen readers. */
export function Trend({ direction, label, value, lowIsGood = false }: {
  direction: 'up' | 'down' | 'level'; label: string; value?: string; lowIsGood?: boolean
}) {
  const good = (direction === 'up') !== lowIsGood
  const Icon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus
  const colour = direction === 'level' ? 'text-[var(--kit-fg,var(--text))]' : good ? 'text-[var(--trend-up)]' : 'text-[var(--trend-down)]'
  return (
    <span role="img" aria-label={label} className={`inline-flex items-center gap-1 whitespace-nowrap align-middle text-base font-bold leading-6 tabular-nums ${colour}`}>
      <Icon size={16} weight="bold" aria-hidden="true" />
      {value}
    </span>
  )
}
