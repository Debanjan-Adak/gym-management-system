import { ArrowClockwise, UsersThree } from '@phosphor-icons/react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { occupancyLevel } from '@/lib/occupancy'
import { Block, SplitBar } from '@/components/kit'
import { useGymCapacity, useOccupancy, useTrainersPresent } from './api'
import { btn } from '@/components/shared/styles'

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
      className={btn('secondary', 'icon', 'disabled:cursor-default')}
    >
      <ArrowClockwise size={20} weight="bold" aria-hidden="true" className={fetching ? 'animate-spin motion-reduce:animate-none' : ''} />
    </button>
  )
}

type CardProps = { size?: 'tall' | 'small'; to?: string }

const HOW_BUSY = { low: 'Quiet', mid: 'Not too busy', high: 'Very busy', full: 'Full' }

/** The live "how busy is it" card: the count over capacity and the level in words, so it never depends on colour.
 *  Tall (Busy page) adds a bar; small is the one on Home. */
export function OccupancyCard({ size = 'tall', to }: CardProps) {
  const { data, isPending, isError, refetch } = useOccupancy()
  const { data: capacity } = useGymCapacity()

  if (isPending) return <Block tone="pink" size={size} icon={UsersThree} label="Busy now" loading />
  if (isError || !data) return <Block tone="pink" size={size} icon={UsersThree} label="Busy now" figure="–" note="Couldn’t load" action={{ label: 'Try again', Icon: ArrowClockwise, onClick: () => void refetch() }} />

  // Without a capacity there is no level to show: just the count.
  if (!capacity || capacity <= 0) return <Block tone="pink" size={size} icon={UsersThree} label="Busy now" figure={String(data.current_occupancy)} note="In the gym" to={to} />

  return <OccupancyTile count={data.current_occupancy} capacity={capacity} size={size} to={to} />
}

/** The level card. Pure (no data loading), so it can be shown for any count. */
export function OccupancyTile({ count, capacity, size = 'tall', to }: CardProps & { count: number; capacity: number }) {
  return (
    <Block
      tone="pink" size={size} icon={UsersThree} label="Busy now" to={to}
      figure={String(count)}
      unit={`/${capacity}`}
      note={HOW_BUSY[occupancyLevel(count, capacity).key]}
      visual={size === 'tall' ? <SplitBar label="Gym capacity used" segments={[{ label: 'Inside', value: count }]} total={capacity} legend={false} /> : undefined}
    />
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
