import { PageHead } from '@/components/kit'
import { ArrivalVoteCard } from './ArrivalVoteCard'
import { ExpectedArrivalsCard } from './ExpectedArrivalsCard'
import { OccupancyCard, OccupancyStatus, TrainersHere } from './OccupancyCard'

export default function OccupancyPage() {
  return (
    <>
      <PageHead title="How busy" />
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <div className="col-span-2 [&>*]:h-full"><OccupancyCard /></div>
        <ArrivalVoteCard />
        <TrainersHere />
        <ExpectedArrivalsCard />
      </div>
      <OccupancyStatus />
    </>
  )
}
