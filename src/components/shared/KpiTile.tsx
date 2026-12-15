import { ArrowDownRight, ArrowUpRight } from '@phosphor-icons/react'
import { DotText } from './Figure'
import { TILE, TILE_LABEL, TILE_LOADING } from './StatTile'

/** Change against last month: an arrow and a percent, green when up, red when down, the same on every report. */
export function Delta({ now, before, unit = '%', label = 'since last month', lowIsGood = false }: { lowIsGood?: boolean; now: number; before: number | null | undefined; unit?: string; label?: string }) {
  if (before === null || before === undefined) return <p className="text-sm font-semibold text-[var(--text-muted)]">No month before to compare</p>
  const pct = before === 0 ? null : Math.round(((now - before) / Math.abs(before)) * 100)
  const diff = unit === 'pp' ? Math.round((now - before) * 10) / 10 : pct
  if (diff === null) return <p className="text-sm font-semibold text-[var(--text-muted)]">Nothing last month</p>
  const up = diff >= 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <p className={`inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-bold leading-snug tabular-nums ${up !== lowIsGood ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
      <Icon size={16} weight="bold" aria-hidden="true" />
      {up ? '+' : '−'}{Math.abs(diff)}{unit === 'pp' ? ' pts' : '%'} <span className="font-semibold text-[var(--text-muted)]">{label}</span>
    </p>
  )
}

export function Kpi({ label, value, loading, children }: { label: string; value: string; loading: boolean; children?: React.ReactNode }) {
  return (
    <div aria-busy={loading || undefined} className={`${TILE} ${loading ? TILE_LOADING : ''} !min-h-0 gap-3`}>
      <p className={TILE_LABEL}>{label}</p>
      <p className="dot-num !my-1 whitespace-nowrap leading-none text-[clamp(1.75rem,8vw,2.75rem)] lg:text-[clamp(2rem,3.2vw,3.5rem)]"><DotText value={value} /></p>
      {children}
    </div>
  )
}

