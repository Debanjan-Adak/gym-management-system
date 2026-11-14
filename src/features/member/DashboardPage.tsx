import { ArrivalVoteCard } from './ArrivalVoteCard'
import { InGymBanner } from './InGymBanner'
import { MembershipCard } from './MembershipCard'
import { OccupancyCard } from './OccupancyCard'
import { UnreadTile } from './UnreadTile'

export default function DashboardPage() {
  return (
    <>
      <h1 className="sr-only">Home</h1>
      <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
        <div className="col-span-2 empty:hidden">
          <InGymBanner />
        </div>
        <div className="col-span-2">
          <MembershipCard />
        </div>
        <OccupancyCard />
        <ArrivalVoteCard />
        <UnreadTile />
      </div>
    </>
  )
}
