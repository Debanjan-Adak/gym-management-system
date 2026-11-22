import { ArrowClockwise } from '@phosphor-icons/react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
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
      className="-m-2 grid size-10 shrink-0 place-items-center rounded-full hover:bg-current/10 disabled:cursor-default"
    >
      <ArrowClockwise size={20} weight="bold" aria-hidden="true" className={fetching ? 'animate-spin' : ''} />
    </button>
  )
}

function Head({ className = '' }: { className?: string }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <p className={`text-base font-extrabold ${className}`}>In the gym now</p>
      <ReloadButton />
    </div>
  )
}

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
        <Head className="text-muted-foreground" />
        <p className="mt-2 text-sm">Live count unavailable right now</p>
      </section>
    )
  }

  const updated = `Updated ${timeFmt.format(new Date(data.updated_at))}`
  const trainerLine = trainers.data != null && trainers.data > 0 ? `${trainers.data} ${trainers.data === 1 ? 'trainer' : 'trainers'} here · ` : ''

  // Without a capacity there is no level to show: just the count.
  if (!capacity || capacity <= 0) {
    return (
      <section className={TILE} aria-live="polite">
        <div className="flex h-6 items-center justify-between gap-2">
          <p className={TILE_LABEL}>In the gym now</p>
          <ReloadButton />
        </div>
        <Figure value={String(data.current_occupancy)} />
        <TileFoot><p className={TILE_NOTE}>{trainerLine}{updated}</p></TileFoot>
      </section>
    )
  }

  return <OccupancyTile count={data.current_occupancy} capacity={capacity} footer={`${trainerLine}${updated}`} action={<ReloadButton />} />
}

/** The colored level tile. Pure (no data loading), so it can be shown for any count. */
export function OccupancyTile({ count, capacity, footer, action }: { count: number; capacity: number; footer: string; action?: ReactNode }) {
  const level = occupancyLevel(count, capacity)
  return (
    <section
      aria-label={`Gym is ${level.label.toLowerCase()}`}
      className="tile flex flex-col rounded-[var(--radius-lg)] p-4 text-[var(--occ-fg)] transition-[background-color] duration-300 lg:p-5"
      style={{ backgroundColor: levelFill(level.key) }}
    >
      <div className="flex h-6 items-center justify-between gap-2">
        <p className={`${TILE_LABEL} opacity-90`}>In the gym now</p>
        {action && <div className="-my-2 -mr-2">{action}</div>}
      </div>
      <Figure value={String(count)} suffix={<span className="ml-2 text-sm font-bold opacity-70">/ {capacity}</span>} />
      <TileFoot>
        <p className="text-xl font-extrabold">{level.label}</p>
        <div className="mt-2 grid grid-cols-4 gap-1" role="img" aria-label={`Busy level ${level.step} of 4`}>
          {LEVELS.map((l) => (
            <span key={l.key} className={`h-1.5 rounded-full ${l.step <= level.step ? 'bg-black' : 'bg-black/20'}`} />
          ))}
        </div>
      </TileFoot>
      <p className="mt-1 text-xs leading-tight opacity-80">{footer}</p>
    </section>
  )
}
