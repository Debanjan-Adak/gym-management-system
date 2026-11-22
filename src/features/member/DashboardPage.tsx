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
      {/* Phone: one card per row. PC: membership across the top, then two cards side by side, so every number gets the same size. */}
      <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
        <div className="col-span-2 empty:hidden">
          <InGymBanner />
        </div>
        <div className="col-span-2">
          <MembershipCard />
        </div>
        <div className="col-span-2 lg:col-span-1 [&>*]:h-full"><OccupancyCard /></div>
        <div className="col-span-2 lg:col-span-1 [&>section]:h-full"><ArrivalVoteCard /></div>
        <UpcomingSessions />
      </div>
    </>
  )
}
