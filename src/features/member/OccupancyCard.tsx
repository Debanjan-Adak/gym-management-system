import { LEVELS, levelFill, occupancyLevel } from '@/lib/occupancy'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useGymCapacity, useOccupancy, useTrainersPresent } from './api'

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' })

/**
 * The live "how busy is it" tile, same size as before. The tile takes the level's color, and the level is also
 * written out and drawn as a 4-step meter, so it never depends on color alone.
 */
export function OccupancyCard() {
  const { data, isPending, isError } = useOccupancy()
  const { data: capacity } = useGymCapacity()
  const trainers = useTrainersPresent()

  if (isPending) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" />
  if (isError || !data) {
    return (
      <section className="tile-hero rounded-[var(--radius-lg)] border p-4">
        <p className="text-base font-extrabold text-muted-foreground">In the gym now</p>
        <p className="mt-2 text-sm">Live count unavailable right now</p>
      </section>
    )
  }

  const updated = `Updated ${timeFmt.format(new Date(data.updated_at))}`
  const trainerLine = trainers.data != null && trainers.data > 0 ? `${trainers.data} ${trainers.data === 1 ? 'trainer' : 'trainers'} here · ` : ''

  // Without a capacity there is no level to show: just the count.
  if (!capacity || capacity <= 0) {
    return (
      <section className="tile-hero rounded-[var(--radius-lg)] border bg-card p-4">
        <p className="text-base font-extrabold text-muted-foreground">In the gym now</p>
        <p className="mt-3 font-dot text-[clamp(2.75rem,17vw,4.5rem)] leading-none lg:text-6xl" aria-live="polite">{data.current_occupancy}</p>
        <p className="mt-2 text-xs text-[var(--text-faint)]">{trainerLine}{updated}</p>
      </section>
    )
  }

  return <OccupancyTile count={data.current_occupancy} capacity={capacity} footer={`${trainerLine}${updated}`} />
}

/** The colored level tile. Pure (no data loading), so it can be shown for any count. */
export function OccupancyTile({ count, capacity, footer }: { count: number; capacity: number; footer: string }) {
  const level = occupancyLevel(count, capacity)
  return (
    <section
      aria-label={`Gym is ${level.label.toLowerCase()}`}
      className="tile-hero flex flex-col rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] lg:p-5 transition-[background-color] duration-300"
      style={{ backgroundColor: levelFill(level.key) }}
    >
      <p className="text-base font-extrabold opacity-90">In the gym now</p>
      <p className="mt-3 font-dot text-[clamp(2.75rem,17vw,4.5rem)] leading-none lg:text-6xl" aria-live="polite">
        {count}
        <span className="ml-1 text-sm font-bold opacity-70">/ {capacity}</span>
      </p>
      <p className="mt-2 font-dot text-2xl leading-tight">{level.label}</p>

      <div className="mt-auto grid grid-cols-4 gap-1 pt-4" role="img" aria-label={`Busy level ${level.step} of 4`}>
        {LEVELS.map((l) => (
          <span key={l.key} className={`h-1.5 rounded-full ${l.step <= level.step ? 'bg-black' : 'bg-black/20'}`} />
        ))}
      </div>

      <p className="mt-3 text-[11px] leading-tight opacity-80">{footer}</p>
    </section>
  )
}
