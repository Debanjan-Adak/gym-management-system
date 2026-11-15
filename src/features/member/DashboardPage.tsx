import { useMyProfile } from './api'
import { ArrivalVoteCard } from './ArrivalVoteCard'
import { InGymBanner } from './InGymBanner'
import { MembershipCard } from './MembershipCard'
import { OccupancyCard } from './OccupancyCard'
import { UpcomingSessions } from './UpcomingSessions'

/** "Hi Sahil": the first name when there is one, otherwise the part of the email before the @ or a dot. */
function useGreetingName() {
  const { data } = useMyProfile()
  const name = data?.full_name?.trim().split(/\s+/)[0] ?? data?.email?.split('@')[0].split(/[._-]/)[0] ?? ''
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : ''
}

export default function DashboardPage() {
  const name = useGreetingName()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">{name ? `Hi ${name}` : 'Hi'}</h1>
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <div className="col-span-2 empty:hidden lg:col-span-4">
          <InGymBanner />
        </div>
        <div className="col-span-2">
          <MembershipCard />
        </div>
        <OccupancyCard />
        <ArrivalVoteCard />
        <UpcomingSessions />
      </div>
    </>
  )
}
