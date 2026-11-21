import { useExpectedArrivals } from './api'
import { SkeletonCard } from '@/components/shared/Skeleton'

const hourFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: true, timeZone: 'Asia/Kolkata' })

export function ExpectedArrivalsCard() {
  const { data, isPending, isError } = useExpectedArrivals()
  return (
    <section className="col-span-2 rounded-[var(--radius-lg)] border bg-card p-4">
      <h2 className="text-lg font-extrabold">Expected today</h2>
      {isPending ? (
        <SkeletonCard className="mt-3 h-12 rounded-md" />
      ) : isError ? (
        <p className="mt-2 text-sm text-muted-foreground">Couldn't load expected arrivals</p>
      ) : data.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">No one has planned a visit yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {data.map((r) => (
            <li key={r.hour_start} className="flex items-center justify-between text-sm">
              <span>{hourFmt.format(new Date(r.hour_start))}</span>
              <span className="font-semibold">{r.planned_count} planned</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
