import { useExpectedArrivals } from '../member/api'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { Block, DotColumns } from '@/components/kit'
import { ComingToday } from '../reception/ComingToday'

const hourFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: true, timeZone: 'Asia/Kolkata' })

/** Who plans to come today: the list, and the crowding by hour beside it (under it on a phone). */
export function ForecastPanel() {
  const arrivals = useExpectedArrivals()
  const rows = arrivals.data ?? []
  const total = rows.reduce((s, r) => s + r.planned_count, 0)
  const at = rows.reduce((best, r, i) => (r.planned_count > rows[best].planned_count ? i : best), 0)

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="min-w-0"><ComingToday base="/owner" /></div>
      {arrivals.isPending ? <SkeletonCard className="h-32 rounded-[var(--radius-lg)]" />
        : arrivals.isError ? <p role="alert" className="text-base">Couldn’t load the forecast. Try again.</p>
        : rows.length > 0 && (
          <Block
            size="tall"
            label="Planned today"
            figure={String(total)}
            note={`Peak ${hourFmt.format(new Date(rows[at].hour_start))}`}
            visual={<DotColumns caption="Planned by hour" data={rows.map((r) => ({ label: hourFmt.format(new Date(r.hour_start)), value: r.planned_count }))} highlight={at} />}
          />
        )}
    </div>
  )
}
