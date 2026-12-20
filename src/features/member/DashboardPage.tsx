import { isWeekendIST, useMyProfile, useYogaOnly } from './api'
import { StreakCard } from './ActivityCalendar'
import { WorkoutsCard } from './WorkoutsPage'
import { LeaderboardCard } from './LeaderboardPage'
import { ArrivalVoteCard } from './ArrivalVoteCard'
import { InGymBanner } from './InGymBanner'
import { MembershipCard } from './MembershipCard'
import { OccupancyCard } from './OccupancyCard'
import { UpcomingSessions } from './UpcomingSessions'
import { CommunityCard } from '../community/CommunityCard'
import { NutritionCard } from '../nutrition/NutritionCard'

/** "Hi Sahil": the first name when there is one, otherwise the part of the email before the @ or a dot. */
function useGreetingName() {
  const { data } = useMyProfile()
  const name = data?.full_name?.trim().split(/\s+/)[0] ?? data?.email?.split('@')[0].split(/[._-]/)[0] ?? ''
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : ''
}

export default function DashboardPage() {
  const name = useGreetingName()
  // Yoga only: no streak, workouts or trainer sessions; "I'll be coming" only on Saturday and Sunday.
  const yoga = useYogaOnly()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">{name ? `Hi ${name}` : 'Hi'}</h1>
      {/* Phones: membership across the top, then the gym and arrival tiles side by side (numbers sized together so they match).
          PC: all three on one row of four columns, streak and workouts half and half below, sessions underneath. */}
      <div className="tile-grid grid grid-flow-dense grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <div className="col-span-2 empty:hidden lg:col-span-4">
          <InGymBanner />
        </div>
        <div className="col-span-2 [&>*]:h-full">
          <MembershipCard />
        </div>
        <div className="[&>*]:h-full"><OccupancyCard /></div>
        {(!yoga || isWeekendIST()) && <div className="[&>*]:h-full"><ArrivalVoteCard /></div>}
        {/* Next line: calories beside the community widget (stacked on phones). */}
        <div className="col-span-2 [&>*]:h-full lg:col-span-1 lg:col-start-1"><NutritionCard /></div>
        <CommunityCard className="col-span-2 lg:col-span-3" />
        {/* PC: streak and workouts share the second row half and half, so the row has no empty columns. */}
        {!yoga && (
          <>
            <div className="[&>*]:h-full lg:col-span-2"><StreakCard /></div>
            <div className="[&>*]:h-full lg:col-span-2"><WorkoutsCard /></div>
            <div className="col-span-2 [&>*]:h-full lg:col-span-4"><LeaderboardCard /></div>
            <UpcomingSessions />
          </>
        )}
      </div>
    </>
  )
}
