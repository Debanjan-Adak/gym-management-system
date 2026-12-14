import type { CSSProperties } from 'react'
import { useUtilization } from './api'

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
const hourNow = () => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()))

/** Average members inside at each hour of the day, one bar per hour. The busiest hour is the orange bar, the current
 *  hour a lighter bar. No extra text around the chart. */
export function UtilizationChart({ days = 30 }: { days?: number }) {
  const { data, isPending, isError } = useUtilization(days)

  if (isPending) return <div aria-busy="true" aria-label="Loading chart" className="skeleton h-64 rounded-[var(--radius-lg)] lg:h-80" />
  if (isError) return <p role="alert" className="text-sm text-muted-foreground">Couldn't load the chart.</p>

  const active = data.filter((d) => d.avg_people > 0)
  if (active.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No visits recorded in the last {days} days</p>
  }
  // From one hour before the first visit to one hour after the last, never narrower than 6AM to 6PM.
  const from = Math.max(0, Math.min(6, active[0].hour - 1))
  const to = Math.min(23, Math.max(18, active[active.length - 1].hour + 1))
  const rows = data
    .filter((d) => d.hour >= from && d.hour <= to)
    .map((d) => ({ hour: d.hour, people: Number(d.avg_people) }))
  const busiest = rows.reduce((a, r) => (r.people > a.people ? r : a), rows[0])
  const now = hourNow()
  const fill = (h: number) => (h === busiest.hour ? 'var(--accent)' : h === now ? 'var(--text-muted)' : 'color-mix(in oklab, var(--text) 32%, transparent)')

  const max = Math.max(4, ...rows.map((r) => r.people))
  const step = Math.max(1, Math.ceil(max / 3))
  const ticks = [3, 2, 1, 0].map((k) => k * step)
  const top = ticks[0]

  // Pill track bars in plain CSS (no chart library): they follow the tile's width without re-rendering, so the
  // Overview's hover reflow stays smooth. Each hour sits on a faint full-height track; the bars wave when the tile is
  // hovered (design/test/DESIGN.md).
  return (
    <div className="bar-wave flex h-64 flex-col lg:h-80" role="img" aria-label={`Average people in the gym by hour over the last ${days} days. Busiest around ${hourLabel(busiest.hour)}, about ${Math.round(busiest.people)} people.`}>
      <div className="relative flex min-h-0 flex-1 pl-8">
        {ticks.map((t) => (
          <div key={t} aria-hidden="true" className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: `${(t / top) * 100}%`, transform: 'translateY(50%)' }}>
            <span className="w-6 text-right text-[0.75rem] tabular-nums text-[var(--text-muted)]">{t}</span>
            <i className="h-px flex-1 bg-[color-mix(in_oklab,var(--text)_8%,transparent)]" />
          </div>
        ))}
        <div className="relative flex flex-1 items-stretch gap-[clamp(2px,0.6vw,6px)] pl-1">
          {rows.map((r, i) => (
            <span key={r.hour} className="relative flex-1 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--text)_7%,transparent)]">
              <span className="bar-fill absolute inset-x-0 bottom-0 h-full" style={{ '--d': `${i * 35}ms` } as CSSProperties}>
                <span
                  className="chart-grow absolute inset-x-0 bottom-0 rounded-full"
                  style={{ height: `${Math.max(r.people > 0 ? 6 : 0, (r.people / top) * 100)}%`, background: fill(r.hour), animationDelay: `${i * 30}ms` }}
                />
              </span>
            </span>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="flex gap-[clamp(2px,0.6vw,6px)] pl-9 pt-2">
        {rows.map((r) => (
          <span key={r.hour} className="flex min-w-0 flex-1 justify-center whitespace-nowrap text-[0.75rem] text-[var(--text-muted)]">{r.hour % 3 === 0 ? hourLabel(r.hour) : ''}</span>
        ))}
      </div>
    </div>
  )
}
