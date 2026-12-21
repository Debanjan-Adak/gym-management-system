import { isWeekendIST, useMyProfile, useYogaOnly } from './api'
import { StreakCard } from './ActivityCalendar'
import { WorkoutsCard } from './WorkoutsPage'
import { LeaderboardCard } from './LeaderboardPage'
import { ArrivalVoteCard } from './ArrivalVoteCard'
import { InGymBanner } from './InGymBanner'
import { MembershipCard, useMembershipUrgent } from './MembershipCard'
import { OccupancyCard } from './OccupancyCard'
import { UpcomingSessions } from './UpcomingSessions'
import { CommunityCard } from '../community/CommunityCard'
import { NutritionCard } from '../nutrition/NutritionCard'

/** "Hi Sahil": the first name when there is one, otherwise the part of the email before the @ or a dot. */
function useGreetingName() {
  const { data } = useMyProfile()
  const name = data?.full_name?.trim().split(/\s+/)[0] ?? data?.email?.split('@')[0].split(/[._-]/)[0] ?? ''
  return name ? [...name][0].toUpperCase() + [...name].slice(1).join('') : ''
}

export default function DashboardPage() {
  const name = useGreetingName()
  // Yoga only: no streak, workouts or trainer sessions; "I'll be coming" only on Saturday and Sunday.
  const yoga = useYogaOnly()
  const urgent = useMembershipUrgent()
  const top = urgent || yoga ? 'membership' : 'streak'
  const membership = <div className="col-span-2 [&>*]:h-full lg:col-span-4"><MembershipCard /></div>
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">{name ? `Hi ${name}` : 'Hi'}</h1>
      {/* Order follows what brings people back: where I stand (membership), my streak and my rank side by side, then my workouts, then what
          is happening now (gym, arrivals), then the rest. (The gym tile is green when quiet, so it sits away from the green membership tile.) Yoga only: no streak or ranking, "I'll be coming" only at the weekend. */}
      <div className="tile-grid grid grid-flow-dense grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <div className="col-span-2 empty:hidden lg:col-span-4">
          <InGymBanner />
        </div>
        {/* Top wide tile: the membership when it needs attention (ending within a week, ended, awaiting payment) or when this is a
            yoga-only plan; otherwise the streak, which is what brings people back. A valid membership then sits right below. */}
        {top === 'membership' ? membership : <div className="col-span-2 [&>*]:h-full lg:col-span-4"><StreakCard /></div>}
        {(!yoga || isWeekendIST()) && <div className="[&>*]:h-full lg:col-span-2"><ArrivalVoteCard /></div>}
        {!yoga && <div className="[&>*]:h-full lg:col-span-2"><WorkoutsCard /></div>}
        {top === 'membership' && !yoga && <div className="col-span-2 [&>*]:h-full lg:col-span-4"><StreakCard /></div>}
        {top !== 'membership' && membership}
        {!yoga && <div className="[&>*]:h-full lg:col-span-2"><LeaderboardCard /></div>}
        <div className="col-span-1 [&>*]:h-full lg:col-span-2"><OccupancyCard /></div>
        <div className="col-span-2 [&>*]:h-full lg:col-span-4"><NutritionCard /></div>
        {!yoga && <UpcomingSessions />}
        <CommunityCard className="col-span-2 lg:col-span-3" />
      </div>
    </>
  )
}
