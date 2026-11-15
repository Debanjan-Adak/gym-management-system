import { ArrivalVoteCard } from './ArrivalVoteCard'
import { InGymBanner } from './InGymBanner'
import { MembershipCard } from './MembershipCard'
import { OccupancyCard } from './OccupancyCard'
import { UnreadTile } from './UnreadTile'
import { UpcomingSessions } from './UpcomingSessions'

export default function DashboardPage() {
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Home</h1>
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <div className="col-span-2 empty:hidden lg:col-span-4">
          <InGymBanner />
        </div>
        <div className="col-span-2">
          <MembershipCard />
        </div>
        <OccupancyCard />
        <ArrivalVoteCard />
        <UnreadTile />
        <UpcomingSessions />
      </div>
    </>
  )
}
