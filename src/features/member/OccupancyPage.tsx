import { PageHead } from '@/components/kit'
import { ArrivalVoteCard } from './ArrivalVoteCard'
import { ComingHours } from './ComingHours'
import { OccupancyCard, OccupancyStatus, TrainersHere } from './OccupancyCard'

export default function OccupancyPage() {
  return (
    <>
      <PageHead title="In the gym" />
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <div className="col-span-2 [&>*]:h-full"><OccupancyCard /></div>
        <ArrivalVoteCard />
        <TrainersHere />
        <ComingHours />
      </div>
      <OccupancyStatus />
    </>
  )
}
