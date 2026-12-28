import { ArrowClockwise, PersonSimpleRun, UsersThree } from '@phosphor-icons/react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { occupancyLevel } from '@/lib/occupancy'
import { Block, SplitBar } from '@/components/kit'
import { useGymCapacity, useOccupancy, useTrainersPresent } from './api'
import { btn } from '@/components/shared/styles'

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' })

const OCC_KEYS = ['occupancy', 'gym-capacity', 'trainers-present', 'expected-arrivals']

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
      className={btn('secondary', 'icon', 'disabled:cursor-default')}
    >
      <ArrowClockwise size={20} weight="bold" aria-hidden="true" className={fetching ? 'animate-spin motion-reduce:animate-none' : ''} />
    </button>
  )
}

type CardProps = { size?: 'wide' | 'small'; to?: string }

const HOW_BUSY = { low: 'Quiet', mid: 'Steady', high: 'Filling up', full: 'Full' }

/** The live "how busy is it" card: the count over capacity and the level in words. Its colour is the level too: green, yellow, orange, red.
 *  Wide (its own page) adds a bar; small is the one on Home. */
export function OccupancyCard({ size = 'wide', to }: CardProps) {
  const { data, isPending, isLoadingError: isError, refetch } = useOccupancy()
  const { data: capacity } = useGymCapacity()

  if (isPending) return <Block tone="pink" size={size} icon={UsersThree} label="In the gym" loading />
  if (isError || !data) return <Block tone="pink" size={size} icon={UsersThree} label="In the gym" figure="–" note="Couldn’t load" action={{ label: 'Try again', Icon: ArrowClockwise, onClick: () => void refetch() }} />

  // Without a capacity there is no level to show: just the count.
  if (!capacity || capacity <= 0) return <Block tone="pink" size={size} icon={UsersThree} label="In the gym" figure={String(data.current_occupancy)} note="Right now" to={to} />

  return <OccupancyTile count={data.current_occupancy} capacity={capacity} size={size} to={to} />
}

/** The level card. Pure (no data loading), so it can be shown for any count. */
export function OccupancyTile({ count, capacity, size = 'wide', to }: CardProps & { count: number; capacity: number }) {
  const { key } = occupancyLevel(count, capacity)
  return (
    <Block
      tone={key} size={size} icon={UsersThree} label="In the gym" to={to}
      figure={String(count)}
      unit={`of ${capacity}`}
      note={count === 0 ? 'Empty' : HOW_BUSY[key]}
      visual={size === 'wide' ? <SplitBar label="Gym capacity used" segments={[{ label: 'Inside', value: count }]} total={capacity} legend={false} /> : undefined}
    />
  )
}

/** How many trainers are in now. */
export function TrainersHere() {
  const { data, isPending, isLoadingError: isError } = useTrainersPresent()
  return <Block tone="blue" icon={PersonSimpleRun} label="Trainers" loading={isPending} figure={isError ? '–' : String(data ?? 0)} note="Here now" />
}

/** In the gym page only: how fresh the count is, with a manual reload. */
export function OccupancyStatus() {
  const { data } = useOccupancy()
  if (!data) return null
  return (
    <div className="mt-2 flex items-center justify-between gap-3">
      <p className="text-base text-muted-foreground">Updated {timeFmt.format(new Date(data.updated_at))}</p>
      <ReloadButton />
    </div>
  )
}
