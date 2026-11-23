import { ArrowClockwise } from '@phosphor-icons/react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { LEVELS, levelFill, occupancyLevel } from '@/lib/occupancy'
import { Figure } from '@/components/shared/Figure'
import { TILE, TILE_LABEL, TILE_NOTE, TileFoot } from '@/components/shared/StatTile'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useGymCapacity, useOccupancy, useTrainersPresent } from './api'

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' })

const OCC_KEYS = ['occupancy', 'gym-capacity', 'trainers-present']

/** Fetches the count, capacity and trainers-here count again. The icon spins while any of them is loading. */
function ReloadButton() {
  const qc = useQueryClient()
  const fetching = useIsFetching({ predicate: (q) => OCC_KEYS.includes(q.queryKey[0] as string) }) > 0
  return (
    <button
      type="button"
      aria-label="Reload"
      title="Reload"
      disabled={fetching}
      onClick={() => OCC_KEYS.forEach((k) => qc.invalidateQueries({ queryKey: [k] }))}
      className="grid size-12 shrink-0 place-items-center rounded-full border transition-colors duration-200 hover:bg-foreground/10 disabled:cursor-default"
    >
      <ArrowClockwise size={20} weight="bold" aria-hidden="true" className={fetching ? 'animate-spin motion-reduce:animate-none' : ''} />
    </button>
  )
}

/**
 * The live "how busy is it" tile. Same anatomy as the owner's tile: label, count over capacity, the level in the dot
 * font and a 4-step meter, so the level never depends on color alone. Home and Busy show the same tile at the same size.
 */
export function OccupancyCard() {
  const { data, isPending, isError } = useOccupancy()
  const { data: capacity } = useGymCapacity()

  if (isPending) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" />
  if (isError || !data) {
    return (
      <section className={`${TILE} tile-hero`}>
        <p className={TILE_LABEL}>In the gym now</p>
        <p className="mt-auto text-sm text-muted-foreground">Live count unavailable right now</p>
      </section>
    )
  }

  // Without a capacity there is no level to show: just the count.
  if (!capacity || capacity <= 0) {
    return (
      <section className={`${TILE} tile-hero`} aria-live="polite">
        <p className={TILE_LABEL}>In the gym now</p>
        <Figure value={String(data.current_occupancy)} top />
        <TileFoot><p className={TILE_NOTE}>People in the gym</p></TileFoot>
      </section>
    )
  }

  return <OccupancyTile count={data.current_occupancy} capacity={capacity} />
}

/** The colored level tile. Pure (no data loading), so it can be shown for any count. */
export function OccupancyTile({ count, capacity }: { count: number; capacity: number }) {
  const level = occupancyLevel(count, capacity)
  return (
    <section
      aria-label={`In the gym now: ${count} of ${capacity}, ${level.label}`}
      aria-live="polite"
      className="tile-hero flex flex-col rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] transition-[background-color] duration-300 lg:p-5"
      style={{ backgroundColor: levelFill(level.key) }}
    >
      <p className={`${TILE_LABEL} opacity-90`}>In the gym now</p>
      <Figure value={String(count)} fit={String(count)} top unit={`/${capacity}`} />
      <TileFoot>
        <p className="font-dot text-xl leading-none lg:text-2xl">{level.label}</p>
        <div className="mt-2 grid grid-cols-4 gap-1" aria-hidden="true">
          {LEVELS.map((l) => (
            <span key={l.key} className={`h-1.5 rounded-full ${l.step <= level.step ? 'bg-[var(--occ-fg)]' : 'bg-[color-mix(in_srgb,var(--occ-fg)_20%,transparent)]'}`} />
          ))}
        </div>
      </TileFoot>
    </section>
  )
}

/** Busy page only: who is on the floor and how fresh the count is, with a manual reload. Sits under the tiles so they keep Home's size. */
export function OccupancyStatus() {
  const { data } = useOccupancy()
  const trainers = useTrainersPresent()
  if (!data) return null
  const n = trainers.data ?? 0
  return (
    <div className="col-span-2 flex items-center justify-between gap-3 self-start pl-1">
      <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
        {n > 0 && <span>{n} {n === 1 ? 'trainer' : 'trainers'} here</span>}
        <span>Updated {timeFmt.format(new Date(data.updated_at))}</span>
      </p>
      <ReloadButton />
    </div>
  )
}
