import { Barbell, Bell, CalendarCheck, ChatCircle, ChatCircleText, Gauge, House, IdentificationCard, PersonSimpleRun, UserCircle, UsersThree } from '@phosphor-icons/react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router'
import '../index.css'
import { SideNav } from '@/components/shared/SideNav'
import { OccupancyTile } from '@/features/member/OccupancyCard'

const items = [
  { to: '/member/dashboard', label: 'Home', Icon: House },
  { to: '/member/membership', label: 'Plan', Icon: IdentificationCard },
  { to: '/member/occupancy', label: 'Busy', Icon: Gauge },
  { to: '/member/workouts', label: 'Workouts', Icon: Barbell },
  { to: '/member/attendance', label: 'Attendance', Icon: CalendarCheck },
  { to: '/member/notifications', label: 'Notifications', Icon: Bell, badge: true },
]
const more = [
  { to: '/member/trainer', label: 'My trainer', Icon: PersonSimpleRun },
  { to: '/member/chat', label: 'Chat', Icon: ChatCircle },
  { to: '/member/community', label: 'Community', Icon: UsersThree },
  { to: '/member/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/member/profile', label: 'Profile', Icon: UserCircle },
]

createRoot(document.getElementById('root')!).render(
  <MemoryRouter initialEntries={['/member/dashboard']}>
    <SideNav brand="Test Gym 1" items={items} more={more} onSignOut={() => {}} />
    <div className="lg:pl-[72px]">
      <div className="mx-auto min-h-dvh max-w-md px-4 pt-4 lg:max-w-5xl lg:px-10 lg:pt-10">
        <h1 className="sr-only">Home</h1>
        <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
          <section className="tile-hero col-span-2 flex flex-col justify-between rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg lg:p-7">
            <p className="text-sm opacity-70 lg:text-base">TEST Monthly</p>
            <h2 className="mt-4 font-dot text-5xl leading-none lg:text-7xl">23 days left</h2>
            <p className="mt-4 font-dot text-base opacity-80 lg:text-xl">Active · ends 7 Dec 2026</p>
          </section>
          <OccupancyTile count={15} capacity={30} />
          <div className="col-span-2 flex min-h-14 gap-3 lg:col-span-4"><span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">Recorded</span><span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">1h 25m</span></div><div className="col-span-2 flex min-h-14 items-center justify-between rounded-[var(--radius-lg)] border bg-card px-5 lg:col-span-4">
            <span className="font-semibold">Notifications</span><span className="text-sm text-muted-foreground">1 unread</span>
          </div>
        </div>
      </div>
    </div>
  </MemoryRouter>,
)
