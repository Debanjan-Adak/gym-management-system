import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { Dropdown } from '@/components/shared/Dropdown'
import { TILE, TILE_LABEL } from '@/components/shared/StatTile'
import { useUtilization } from './api'

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
const PERIODS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
] as const
type Days = (typeof PERIODS)[number]['value']

/** Busy hours on the Overview, as the widget tile in design/test/DESIGN.md ("Analytics"): a period switch and
 *  pill track bars, the busiest hour in the accent. Changing the period keeps the old
 *  bars on screen and tweens them to the new heights; the bars wave when the tile is hovered. Plain CSS bars (no
 *  chart library), so the Overview's hover reflow stays smooth. The whole tile opens attendance. */
export function BusyHoursTile({ className = '' }: { className?: string }) {
  const [days, setDays] = useState<Days>('30')
  const { data, isPending, isError } = useUtilization(Number(days))

  const active = (data ?? []).filter((d) => d.avg_people > 0)
  // From one hour before the first visit to one hour after the last, never narrower than 6 am to 6 pm.
  const from = active.length ? Math.max(0, Math.min(6, active[0].hour - 1)) : 6
  const to = active.length ? Math.min(23, Math.max(18, active[active.length - 1].hour + 1)) : 18
  const rows = (data ?? []).filter((d) => d.hour >= from && d.hour <= to).map((d) => ({ hour: d.hour, people: Number(d.avg_people) }))
  const busiest = rows.reduce((a, r) => (r.people > a.people ? r : a), rows[0] ?? { hour: 18, people: 0 })
  const step = Math.max(1, Math.ceil(Math.max(3, busiest.people) / 3))
  const top = step * 3

  return (
    <section data-still className={`${TILE} relative lg:px-6 lg:py-[22px] ${className}`}>
      <Link to="/owner/attendance" aria-label="Busy hours. Open attendance" className="absolute inset-0 z-10 rounded-[var(--radius-lg)]" />
      <div className="flex items-center justify-between gap-3">
        <h2 className={TILE_LABEL}>Busy hours</h2>
        <div className="relative z-20">
          <Dropdown label="Busy hours period" value={days} options={[...PERIODS]} onChange={setDays} align="right" compact />
        </div>
      </div>

      {isPending && !data ? (
        <div aria-busy="true" aria-label="Loading chart" className="skeleton mt-4 h-64 rounded-[var(--radius-md)] lg:h-72" />
      ) : isError ? (
        <p role="alert" className="mt-4 text-sm">Couldn't load the chart.</p>
      ) : active.length === 0 ? (
        <p className="my-auto py-10 text-center text-sm">No visits recorded in the last {days} days</p>
      ) : (
        <>

          <div className="bar-wave mt-3 flex h-56 flex-col lg:h-auto lg:min-h-40 lg:flex-1" role="img" aria-label={`Average people in the gym by hour over the last ${days} days. Busiest around ${hourLabel(busiest.hour)}, about ${Math.round(busiest.people)} people.`}>
            <div className="relative flex min-h-0 flex-1 pl-8">
              {[3, 2, 1, 0].map((k) => (
                <span key={k} aria-hidden="true" className="absolute left-0 w-6 text-right text-[0.75rem] tabular-nums opacity-60" style={{ bottom: `${(k / 3) * 100}%`, transform: 'translateY(50%)' }}>{k * step}</span>
              ))}
              <div className="flex flex-1 items-stretch gap-[clamp(3px,0.7vw,8px)] pl-1">
                {rows.map((r, i) => (
                  <span key={r.hour} className="relative flex-1 overflow-hidden rounded-full bg-[color-mix(in_oklab,currentColor_7%,transparent)]">
                    <span className="bar-fill absolute inset-0" style={{ '--d': `${i * 35}ms` } as CSSProperties}>
                      {/* A full-height pill slid down inside its track: the tween is a transform, not a height change. */}
                      <span
                        className="bar-rise absolute inset-0 rounded-full transition-[transform,background-color] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
                        style={{ transform: `translateY(${100 - (r.people > 0 ? Math.max(8, (r.people / top) * 100) : 0)}%)`, background: r.hour === busiest.hour ? 'var(--accent)' : 'color-mix(in oklab, currentColor 32%, transparent)', animationDelay: `${i * 30}ms` }}
                      />
                    </span>
                  </span>
                ))}
              </div>
            </div>
            <div aria-hidden="true" className="flex gap-[clamp(3px,0.7vw,8px)] pl-9 pt-2">
              {rows.map((r) => (
                <span key={r.hour} className="flex min-w-0 flex-1 justify-center whitespace-nowrap text-[0.75rem] opacity-70">{r.hour % 3 === 0 ? hourLabel(r.hour) : ''}</span>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  )
}
