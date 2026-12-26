import { DotText } from './Figure'
import { TILE, TILE_LABEL, TILE_LOADING } from './StatTile'
import { Trend } from './Trend'

/** Change against last month: an arrow and a percent, green when good, red when bad, the same on every report. */
export function Delta({ now, before, unit = '%', label = 'since last month', lowIsGood = false }: { lowIsGood?: boolean; now: number; before: number | null | undefined; unit?: string; label?: string }) {
  if (before === null || before === undefined) return <p className="text-sm font-semibold text-[var(--text-muted)]">No month before to compare</p>
  const pct = before === 0 ? null : Math.round(((now - before) / Math.abs(before)) * 100)
  const diff = unit === 'pp' ? Math.round((now - before) * 10) / 10 : pct
  if (diff === null) return <p className="text-sm font-semibold text-[var(--text-muted)]">Nothing last month</p>
  const direction = diff > 0 ? 'up' : diff < 0 ? 'down' : 'level'
  const value = `${Math.abs(diff)}${unit === 'pp' ? ' pts' : '%'}`
  const word = diff > 0 ? `Up ${value}` : diff < 0 ? `Down ${value}` : 'Level'
  return <p><Trend direction={direction} value={value} label={`${word} ${label}`} lowIsGood={lowIsGood} /></p>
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
