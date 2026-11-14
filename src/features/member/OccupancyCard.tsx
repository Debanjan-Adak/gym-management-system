import { useOccupancy } from './api'

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' })

export function OccupancyCard() {
  const { data, isPending, isError } = useOccupancy()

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
      <p className="mt-2 text-xs text-[var(--text-faint)]">Updated {timeFmt.format(new Date(data.updated_at))}</p>
    </section>
  )
}
