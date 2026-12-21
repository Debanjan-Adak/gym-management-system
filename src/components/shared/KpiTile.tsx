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
  // A small pill with only the arrow and the change, kept on one line; the words sit after it as plain text and wrap on their own.
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold leading-5">
      <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-black/25 px-2 py-1 font-bold tabular-nums ${up !== lowIsGood ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
        <Icon size={16} weight="bold" aria-hidden="true" />
        {up ? '+' : '−'}{Math.abs(diff)}{unit === 'pp' ? ' pts' : '%'}
      </span>
      <span>{label}</span>
    </p>
  )
}

/** The report tile. `tone` fills it with one of the TONE colours; `onOpen` makes the whole tile a button (open = its list is showing). */
export function Kpi({ label, value, loading, children, tone, onOpen, open, chars }: { label: string; value: string; chars?: number; loading: boolean; children?: React.ReactNode; tone?: string; onOpen?: () => void; open?: boolean }) {
  const cls = `${TILE} [container-type:inline-size] [--kpi-cap:clamp(2.5rem,11vw,3.25rem)] lg:[--kpi-cap:clamp(2rem,3.2vw,3.5rem)] ${loading ? TILE_LOADING : ''} ${tone ?? ''} !min-h-0 gap-3 ${onOpen ? 'text-left transition-[filter] duration-[var(--dur-press)] active:brightness-95 motion-reduce:transition-none' : ''} ${open ? 'ring-2 ring-foreground' : ''}`
  const body = (
    <>
      <p className={TILE_LABEL}>{label}</p>
      <p className="dot-num !my-1 whitespace-nowrap leading-none" style={{ fontSize: `min(var(--kpi-cap), ${Math.max(8, Math.floor(88 / (Math.max(chars ?? value.length, 3) * 0.5)))}cqi)` }}><DotText value={value} /></p>
      {children}
    </>
  )
  return onOpen
    ? <button type="button" onClick={onOpen} aria-pressed={open} aria-busy={loading || undefined} className={cls}>{body}</button>
    : <div aria-busy={loading || undefined} className={cls}>{body}</div>
}
