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

  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground">
        <b className="text-foreground">{total}</b> planning to come today · busiest hour <b className="text-foreground">{peak ? hourFmt.format(new Date(peak.hour_start)) : '–'}</b> · capacity <b className="text-foreground">{capacity ?? '–'}</b>
      </p>
      <div className="mb-4"><ComingToday base="/owner" /></div>
      {rows.length === 0 ? (
        <p className="rounded-[var(--radius-lg)] border bg-card py-8 text-center text-sm text-muted-foreground">Nobody has said they plan to come yet</p>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-lg)] border bg-card">
          <table className="w-full text-left text-[0.9375rem]">
            <caption className="sr-only">Planned arrivals by hour</caption>
            <thead className="bg-secondary text-[0.8125rem] text-muted-foreground">
              <tr>
                <th scope="col" className="py-3 pl-4 pr-3 font-semibold lg:pl-6">Hour</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Planned</th>
                <th scope="col" className="py-3 pl-3 pr-4 font-semibold lg:pr-6">{capacity ? 'Of capacity' : ''}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const p = pct(r.planned_count)
                return (
                  <tr key={r.hour_start} className="border-t border-dashed">
                    <th scope="row" className="py-2.5 pl-4 pr-3 font-semibold lg:pl-6">{hourFmt.format(new Date(r.hour_start))}</th>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.planned_count}</td>
                    <td className="w-1/2 py-2.5 pl-3 pr-4 lg:pr-6">
                      {p !== null && (
                        <span className="flex items-center gap-3">
                          <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary" role="presentation"><span className="block h-full rounded-full bg-[var(--success)]" style={{ width: `${Math.min(100, p)}%` }} /></span>
                          <span className="w-10 text-right text-sm font-semibold tabular-nums">{p}%</span>
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
