import { ArrowClockwise, PersonSimpleRun, UsersThree } from '@phosphor-icons/react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { occupancyLevel } from '@/lib/occupancy'
import { Block, SplitBar } from '@/components/kit'
import type { RoundAction } from '@/components/kit/RoundButton'
import { useGymCapacity, useOccupancy, useTrainersPresent } from './api'

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' })

const OCC_KEYS = ['occupancy', 'gym-capacity', 'trainers-present', 'expected-arrivals']

/** Fetches the count, capacity, trainers and arrivals again. */
export function useReloadOccupancy() {
  const qc = useQueryClient()
  return {
    busy: useIsFetching({ predicate: (q) => OCC_KEYS.includes(q.queryKey[0] as string) }) > 0,
    reload: () => OCC_KEYS.forEach((k) => qc.invalidateQueries({ queryKey: [k] })),
  }
}

type CardProps = { size?: 'wide' | 'small'; to?: string; /** A round button in the card's corner. */ action?: RoundAction }

const HOW_BUSY = { low: 'Quiet', mid: 'Steady', high: 'Filling up', full: 'Full' }

/** The live "how busy is it" card: the count over capacity and the level in words. Its colour is the level too: green, yellow, orange, red.
 *  Small is the one on Home. Wide leads the In the gym page, which already has the name: the level is a pill, with a bar and the time of the count. */
export function OccupancyCard({ size = 'wide', to, action }: CardProps) {
  const { data, isPending, isLoadingError: isError, refetch } = useOccupancy()
  const { data: capacity } = useGymCapacity()
  const wide = size === 'wide'
  const name = wide ? 'Right now' : 'In the gym'

  if (isPending) return <Block tone="pink" size={size} icon={wide ? undefined : UsersThree} label={name} loading note={'\u00a0'} visual={wide ? <SplitBar label="Gym capacity used" segments={[]} total={1} legend={false} /> : undefined} />
  if (isError || !data) return <Block tone="pink" size={size} icon={wide ? undefined : UsersThree} label={name} figure="–" note="Couldn’t load" action={{ label: 'Try again', Icon: ArrowClockwise, onClick: () => void refetch() }} />

  const updated = `Updated ${timeFmt.format(new Date(data.updated_at))}`
  // Without a capacity there is no level to show: just the count.
  if (!capacity || capacity <= 0) return <Block tone="pink" size={size} icon={wide ? undefined : UsersThree} label={name} figure={String(data.current_occupancy)} note={wide ? updated : 'Right now'} to={to} action={action} />

  return <OccupancyTile count={data.current_occupancy} capacity={capacity} size={size} to={to} updated={updated} action={action} />
}

/** The level card. Pure (no data loading), so it can be shown for any count. */
export function OccupancyTile({ count, capacity, size = 'wide', to, updated, action }: CardProps & { count: number; capacity: number; updated?: string }) {
  const { key } = occupancyLevel(count, capacity)
  const wide = size === 'wide'
  const level = count === 0 ? 'Empty' : HOW_BUSY[key]
  return (
    <Block
      tone={key} size={size} icon={wide ? undefined : UsersThree} label={wide ? 'Right now' : 'In the gym'} to={to} badge={wide ? level : undefined} action={action}
      figure={String(count)}
      unit={`of ${capacity}`}
      note={wide ? updated : level}
      visual={wide ? <SplitBar label="Gym capacity used" segments={[{ label: 'Inside', value: count }]} total={capacity} legend={false} /> : undefined}
    />
  )
}

/** How many trainers are in now. */
export function TrainersHere() {
  const { data, isPending, isLoadingError: isError } = useTrainersPresent()
  return <Block tone="blue" icon={PersonSimpleRun} label="Trainers" loading={isPending} figure={isError ? '–' : String(data ?? 0)} note="Here now" />
}
