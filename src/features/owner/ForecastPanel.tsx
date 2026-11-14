import { useExpectedArrivals, useOccupancy } from '../member/api'
import { useGymSettings } from './api'

const hourFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: true, timeZone: 'Asia/Kolkata' })

/** Approximate crowding by hour, from members who said they plan to come today. */
export function ForecastPanel() {
  const arrivals = useExpectedArrivals()
  const settings = useGymSettings()
  const occupancy = useOccupancy()
  const capacity = settings.data?.max_capacity ?? null

  if (arrivals.isPending) return <div className="h-32 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" />
  if (arrivals.isError) return <p role="alert" className="text-sm">Couldn't load the forecast.</p>

  const rows = arrivals.data
  const total = rows.reduce((s, r) => s + r.planned_count, 0)
  const peak = rows.reduce<(typeof rows)[number] | null>((best, r) => (!best || r.planned_count > best.planned_count ? r : best), null)
  const pct = (n: number) => (capacity ? Math.round((n / capacity) * 100) : null)

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg" aria-label="Forecast summary">
        <p className="text-sm opacity-70">Members planning to come today</p>
        <p className="mt-1 font-heading text-5xl font-black leading-none">{total}</p>
        <p className="mt-3 text-sm">
          {peak
            ? `Busiest hour: ${hourFmt.format(new Date(peak.hour_start))} with ${peak.planned_count} planned${pct(peak.planned_count) !== null ? ` (about ${pct(peak.planned_count)}% of capacity)` : ''}.`
            : 'Nobody has said they plan to come yet.'}
        </p>
        <p className="mt-1 text-sm opacity-70">
          Inside now: {occupancy.data?.current_occupancy ?? '—'}
          {capacity ? ` · Capacity ${capacity}` : ' · Capacity not set'}
        </p>
      </section>

      {rows.length > 0 && (
        <ul className="flex flex-col gap-[var(--tile-gap)]" aria-label="Planned arrivals by hour">
          {rows.map((r) => {
            const p = pct(r.planned_count)
            return (
              <li key={r.hour_start} className="rounded-[var(--radius-lg)] border bg-card p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold">{hourFmt.format(new Date(r.hour_start))}</span>
                  <span className="text-sm">
                    {r.planned_count} planned{p !== null ? ` · about ${p}% of capacity` : ''}
                  </span>
                </div>
                {p !== null && (
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary" role="presentation">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, p)}%` }} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <p className="text-xs text-muted-foreground">
        This is an estimate. It counts only members who said they plan to come at that hour. Not everyone who plans shows up, and people who did not say
        they were coming may still arrive. It shows arrivals per hour, not how long people stay.
      </p>
    </div>
  )
}
