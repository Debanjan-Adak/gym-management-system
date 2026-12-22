import { isWeekendIST, useMyProfile, useYogaOnly } from './api'
import { StreakCard } from './ActivityCalendar'
import { WorkoutsCard } from './WorkoutsPage'
import { ArrivalVoteCard } from './ArrivalVoteCard'
import { HomeCarousel } from './HomeCarousel'
import { InGymBanner } from './InGymBanner'
import { OccupancyCard } from './OccupancyCard'
import { UpcomingSessions } from './UpcomingSessions'
import { useHomeSlides } from './useHomeSlides'
import { CommunityCard } from '../community/CommunityCard'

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
  const highlights = useHomeSlides()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">{name ? `Hi ${name}` : 'Hi'}</h1>
      {/* The swipe card on top holds membership, rank and calories (or the newest post), so none of them has a tile below.
          Then my streak and workouts, what is happening now (gym, arrivals), then the rest. */}
      <div className="tile-grid grid grid-flow-dense grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <div className="col-span-2 empty:hidden lg:col-span-4">
          <InGymBanner />
        </div>
        <div className="col-span-2 min-w-0 empty:hidden lg:col-span-4">
          <HomeCarousel {...highlights} />
        </div>
        {!yoga && <div className="[&>*]:h-full lg:col-span-2"><StreakCard /></div>}
        {(!yoga || isWeekendIST()) && <div className="[&>*]:h-full lg:col-span-2"><ArrivalVoteCard /></div>}
        {!yoga && <div className="[&>*]:h-full lg:col-span-2"><WorkoutsCard /></div>}
        <div className="col-span-1 [&>*]:h-full lg:col-span-2"><OccupancyCard /></div>
        {!yoga && <UpcomingSessions />}
        {!highlights.loading && !highlights.slides.includes('post') && <CommunityCard className="col-span-2 lg:col-span-3" />}
      </div>
    </>
  )
}
