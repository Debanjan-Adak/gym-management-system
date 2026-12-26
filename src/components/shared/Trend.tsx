import { ArrowDownRight, ArrowUpRight, Minus } from '@phosphor-icons/react'
import { statusFill } from './styles'

/** A change as a symbol: arrow up, arrow down, or a grey ring for level. Green is good and red is bad; `lowIsGood`
 *  swaps the colours, not the arrow. `label` is the whole sentence, read by screen readers. */
export function Trend({ direction, label, value, lowIsGood = false }: {
  direction: 'up' | 'down' | 'level'; label: string; value?: string; lowIsGood?: boolean
}) {
  const good = (direction === 'up') !== lowIsGood
  const Icon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus
  const look = direction === 'level' ? 'ring-2 ring-inset ring-[var(--status-neutral)]' : `${good ? statusFill.good : statusFill.bad} text-[var(--status-fg)]`
  return (
    <span role="img" aria-label={label} className="inline-flex shrink-0 items-center gap-2 align-middle">
      <span className={`grid size-8 place-items-center rounded-full ${look}`}><Icon size={20} weight="bold" aria-hidden="true" /></span>
      {value && <span className="text-base font-bold tabular-nums">{value}</span>}
    </span>
  )
}
