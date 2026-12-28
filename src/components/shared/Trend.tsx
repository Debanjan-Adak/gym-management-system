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
    <span role="img" aria-label={label} className={`inline-block whitespace-nowrap text-base font-bold leading-6 tabular-nums ${colour}`}>
      {/* Plain inline text, so the words share the baseline of the text beside them; the arrow is centred on the capitals. */}
      <Icon size={16} weight="bold" aria-hidden="true" className={`inline-block ${value ? 'mr-1' : ''}`} style={{ verticalAlign: 'calc(0.5cap - 8px)' }} />
      {value}
    </span>
  )
}
