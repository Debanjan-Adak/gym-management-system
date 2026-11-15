import {
  Barbell, Bell, CalendarCheck, ChatCircle, ChatCircleText, DotsThreeCircle, Gauge, House, IdentificationCard, PersonSimpleRun, UserCircle, UsersThree,
} from '@phosphor-icons/react'
import { NavLink, Outlet } from 'react-router'
import { GestureShell } from '@/components/shared/GestureShell'
import { NotificationBell } from '@/components/shared/NotificationBell'
import { SideNav, type NavItem } from '@/components/shared/SideNav'
import { useAuth } from '@/features/auth/AuthProvider'
import { useGymProfile } from '@/features/public/api'
import { useNotifications } from './api'
import { useCheckInToasts } from './useCheckInToasts'

// Phones: icon-only bottom bar (Regular for inactive, Fill for the selected tab; aria-label keeps each tab named).
const tabs = [
  { to: '/member/dashboard', label: 'Home', Icon: House },
  { to: '/member/membership', label: 'Plan', Icon: IdentificationCard },
  { to: '/member/occupancy', label: 'Busy', Icon: Gauge },
  { to: '/member/workouts', label: 'Train', Icon: Barbell },
  { to: '/member/more', label: 'More', Icon: DotsThreeCircle },
]

// PC: the same destinations plus the ones the phone keeps behind "More", in a left rail.
const railMore: NavItem[] = [
  { to: '/member/trainer', label: 'My trainer', Icon: PersonSimpleRun },
  { to: '/member/chat', label: 'Chat', Icon: ChatCircle },
  { to: '/member/community', label: 'Community', Icon: UsersThree },
  { to: '/member/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/member/profile', label: 'Profile', Icon: UserCircle },
]

export default function MemberLayout() {
  useCheckInToasts()
  const { signOut } = useAuth()
  const { data: gym } = useGymProfile()
  const notifications = useNotifications()
  const unread = notifications.data?.filter((n) => !n.read_at).length ?? 0
  const hasUnread = unread > 0

  const railItems: NavItem[] = [
    { to: '/member/dashboard', label: 'Home', Icon: House },
    { to: '/member/membership', label: 'Plan', Icon: IdentificationCard },
    { to: '/member/occupancy', label: 'Busy', Icon: Gauge },
    { to: '/member/workouts', label: 'Workouts', Icon: Barbell },
    { to: '/member/attendance', label: 'Attendance', Icon: CalendarCheck },
    { to: '/member/notifications', label: 'Notifications', Icon: Bell, badge: hasUnread },
  ]

  return (
    <GestureShell>
      <SideNav brand={gym?.gym_name ?? 'Gym'} items={railItems} more={railMore} onSignOut={signOut} />
      <div className="lg:pl-[72px]">
        <div className="relative mx-auto min-h-dvh max-lg:[&>:first-child]:pr-14 max-w-md px-4 pb-28 pt-4 lg:max-w-6xl lg:px-12 lg:pb-16 lg:pt-10">
          <Outlet />
          <NotificationBell to="/member/notifications" unread={unread} />
        </div>
      </div>
      <nav
        aria-label="Member"
        className="fixed inset-x-0 bottom-0 z-40 mx-auto grid max-w-md grid-cols-5 border-t bg-background pb-[max(env(safe-area-inset-bottom),0.25rem)] lg:hidden"
      >
        {tabs.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={label}
            className={({ isActive }) => `flex min-h-16 items-center justify-center ${isActive ? 'text-foreground' : 'text-muted-foreground'}`}
          >
            {({ isActive }) => <Icon size={28} weight={isActive ? 'fill' : 'regular'} aria-hidden="true" />}
          </NavLink>
        ))}
      </nav>
    </GestureShell>
  )
}
