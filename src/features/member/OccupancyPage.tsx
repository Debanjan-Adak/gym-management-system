import { ArrivalVoteCard } from './ArrivalVoteCard'
import { ExpectedArrivalsCard } from './ExpectedArrivalsCard'
import { OccupancyCard } from './OccupancyCard'

export default function OccupancyPage() {
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Busy</h1>
      {/* Same as Home: the two tiles side by side, numbers sized together. */}
      <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
        <div className="[&>*]:h-full"><OccupancyCard /></div>
        <div className="[&>section]:h-full"><ArrivalVoteCard /></div>
        <ExpectedArrivalsCard />
      </div>
    </>
  )
}
