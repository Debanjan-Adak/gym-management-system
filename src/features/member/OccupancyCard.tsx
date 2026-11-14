import { useGymCapacity, useOccupancy, useTrainersPresent } from './api'

// Level thresholds are a product choice (share of capacity); the label always accompanies the color.
function level(count: number, capacity: number) {
  const r = count / capacity
  if (r >= 0.95) return { text: 'Full', color: 'var(--occ-full)' }
  if (r >= 0.75) return { text: 'Busy', color: 'var(--occ-high)' }
  if (r >= 0.4) return { text: 'Moderate', color: 'var(--occ-mid)' }
  return { text: 'Quiet', color: 'var(--occ-low)' }
}

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' })

export function OccupancyCard() {
  const { data, isPending, isError } = useOccupancy()
  const { data: capacity } = useGymCapacity()
  const trainers = useTrainersPresent()

  if (isPending) return <div className="h-36 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" />
  if (isError || !data) {
    return (
      <section className="rounded-[var(--radius-lg)] border p-4">
        <p className="text-sm text-muted-foreground">In the gym now</p>
        <p className="mt-2 text-sm">Live count unavailable right now.</p>
      </section>
    )
  }

  return (
    <section className="rounded-[var(--radius-lg)] border bg-card p-4">
      <p className="text-sm text-muted-foreground">In the gym now</p>
      <p className="mt-2 font-heading text-6xl font-black leading-none" aria-live="polite">{data.current_occupancy}</p>
      {capacity != null && capacity > 0 && (
        <p className="mt-2 text-xs" style={{ color: level(data.current_occupancy, capacity).color }}>
          {level(data.current_occupancy, capacity).text} · of {capacity}
        </p>
      )}
      {trainers.data != null && trainers.data > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">{trainers.data} {trainers.data === 1 ? 'trainer' : 'trainers'} here</p>
      )}
      <p className="mt-2 text-xs text-[var(--text-faint)]">Updated {timeFmt.format(new Date(data.updated_at))}</p>
    </section>
  )
}
