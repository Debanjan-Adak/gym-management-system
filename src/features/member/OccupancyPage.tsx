import { ArrivalVoteCard } from './ArrivalVoteCard'
import { ExpectedArrivalsCard } from './ExpectedArrivalsCard'
import { OccupancyCard, OccupancyStatus } from './OccupancyCard'

export default function OccupancyPage() {
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Busy</h1>
      {/* The same two tiles as Home, at the same size; trainers here, last update and reload sit underneath. */}
      <div className="grid grid-flow-dense grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <div className="[&>*]:h-full"><OccupancyCard /></div>
        <div className="[&>*]:h-full"><ArrivalVoteCard /></div>
        <OccupancyStatus />
        <ExpectedArrivalsCard />
      </div>
    </>
  )
}
