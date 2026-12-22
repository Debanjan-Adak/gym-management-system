import { ArrowDownRight, ArrowUpRight, type Icon } from '@phosphor-icons/react'
import { DotText } from '@/components/shared/Figure'
import { TILE_LABEL, TONE } from '@/components/shared/StatTile'

const TONES = [TONE.refOrange, TONE.refLilac, TONE.refPink, TONE.refYellow]

export type StripItem = { label: string; value: string; Icon: Icon; /** Percent against last month. */ change?: number | null }

/** A tile strip with an icon on each tile. Every figure is the same size. */
export function IconStrip({ items, columns }: { items: StripItem[]; columns: 'grid-cols-2' | 'grid-cols-3' }) {
  return (
    <dl className={`grid gap-[var(--tile-gap)] ${columns}`}>
      {items.map(({ label, value, Icon, change }, i) => (
        <div key={label} className={`flex min-w-0 flex-col justify-between gap-2 rounded-[var(--radius-lg)] p-2 ${TONES[i % TONES.length]}`}>
          <dt className="flex flex-col gap-2 p-1">
            <span className="flex items-center justify-between gap-2">
              <Icon size={24} weight="fill" aria-hidden="true" />
              {change != null && (
                <span className="inline-flex items-center gap-1 text-sm font-bold tabular-nums">
                  {change >= 0 ? <ArrowUpRight size={16} weight="bold" aria-hidden="true" /> : <ArrowDownRight size={16} weight="bold" aria-hidden="true" />}
                  <span className="sr-only">{change >= 0 ? 'Up' : 'Down'} </span>{Math.abs(change)}%<span className="sr-only"> against last month</span>
                </span>
              )}
            </span>
            <span className={TILE_LABEL}>{label}</span>
          </dt>
          <dd className="dot-num whitespace-nowrap p-1 text-3xl"><DotText value={value} /></dd>
        </div>
      ))}
    </dl>
  )
}
