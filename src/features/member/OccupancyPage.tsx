import { ArrivalVoteCard } from './ArrivalVoteCard'
import { ExpectedArrivalsCard } from './ExpectedArrivalsCard'
import { OccupancyCard } from './OccupancyCard'

export default function OccupancyPage() {
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Busy</h1>
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <OccupancyCard />
        <ArrivalVoteCard />
        <ExpectedArrivalsCard />
      </div>
    </>
  )
}
