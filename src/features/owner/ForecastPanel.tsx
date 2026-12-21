import { useExpectedArrivals } from '../member/api'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useGymSettings } from './api'
import { ComingToday } from '../reception/ComingToday'

const hourFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: true, timeZone: 'Asia/Kolkata' })

/** Approximate crowding by hour, from members who said they plan to come today. */
export function ForecastPanel() {
  const arrivals = useExpectedArrivals()
  const settings = useGymSettings()
  const capacity = settings.data?.max_capacity ?? null

  if (arrivals.isPending) return <SkeletonCard className="h-32 rounded-[var(--radius-lg)]" />
  if (arrivals.isError) return <p role="alert" className="text-sm">Couldn't load the forecast</p>

  const rows = arrivals.data
  const total = rows.reduce((s, r) => s + r.planned_count, 0)
  const peak = rows.reduce<(typeof rows)[number] | null>((best, r) => (!best || r.planned_count > best.planned_count ? r : best), null)
  const pct = (n: number) => (capacity ? Math.round((n / capacity) * 100) : null)

  // Bars scale to the gym's capacity, or to the busiest hour when no capacity is set.
  const scale = capacity ?? Math.max(1, ...rows.map((r) => r.planned_count))

  return (
    <>
      {rows.length > 0 && (
        <section aria-labelledby="by-hour" className="mb-0 rounded-[var(--radius-lg)] bg-[var(--surface)] p-4">
          <h2 id="by-hour" className="text-lg font-extrabold">Planned by hour</h2>
          <p className="mt-1 text-base text-muted-foreground">
            {total} in all, busiest at {peak ? hourFmt.format(new Date(peak.hour_start)) : '–'}{capacity ? `, room for ${capacity}` : ''}
          </p>
          <ul className="mt-4 flex flex-col gap-3">
            {rows.map((r) => {
              const p = pct(r.planned_count)
              const top = peak?.hour_start === r.hour_start
              return (
                <li key={r.hour_start} className="grid min-h-11 grid-cols-[4rem_1fr_3rem] items-center gap-3">
                  <span className="text-base font-semibold">{hourFmt.format(new Date(r.hour_start))}</span>
                  <span className="h-3 overflow-hidden rounded-full bg-[var(--surface-2)]" role="presentation">
                    <span className={`block h-full rounded-full ${top ? 'bg-[var(--ref-orange)]' : 'bg-[var(--ref-lilac)]'}`} style={{ width: `${Math.max(4, Math.min(100, (r.planned_count / scale) * 100))}%` }} />
                  </span>
                  <span className="text-right text-base font-semibold tabular-nums" aria-label={p !== null ? `${r.planned_count}, ${p}% of capacity` : undefined}>{r.planned_count}</span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <div className="mt-4"><ComingToday base="/owner" /></div>
    </>
  )
}
