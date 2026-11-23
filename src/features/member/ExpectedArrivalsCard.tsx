import { Clock } from '@phosphor-icons/react'
import { Avatar, CompactRow, ListCard } from '@/components/shared/ListCard'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useExpectedArrivals } from './api'

const hourFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: true, timeZone: 'Asia/Kolkata' })

/** How many people plan to come in each hour today. A count per hour, never names. */
export function ExpectedArrivalsCard() {
  const { data, isPending, isError } = useExpectedArrivals()
  if (isPending) return <SkeletonCard className="col-span-2 h-40 rounded-[var(--radius-lg)] lg:col-start-3 lg:row-span-2 lg:row-start-1" />
  return (
    <div className="col-span-2 lg:col-start-3 lg:row-span-2 lg:row-start-1">
      <ListCard
        title="Expected today"
        empty={isError ? "Couldn't load expected arrivals" : data.length === 0 ? 'No one has planned a visit yet' : undefined}
      >
        {(data ?? []).map((r) => (
          <CompactRow
            key={r.hour_start}
            avatar={<Avatar><Clock size={22} /></Avatar>}
            title={hourFmt.format(new Date(r.hour_start))}
            meta="Planned arrivals"
            value={<span className="text-sm font-semibold tabular-nums">{r.planned_count}</span>}
          />
        ))}
      </ListCard>
    </div>
  )
}
