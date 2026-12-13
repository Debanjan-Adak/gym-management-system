import {
  AppleLogo, Barbell, Bell, CalendarCheck, ChatCircle, ChatCircleText, DotsThreeCircle, Gauge, House, IdentificationCard, PersonSimpleRun, UserCircle, UsersThree,
} from '@phosphor-icons/react'
import { Outlet } from 'react-router'
import { BackButton } from '@/components/shared/BackButton'
import { BottomTabs, type Tab } from '@/components/shared/BottomTabs'
import { GestureShell } from '@/components/shared/GestureShell'
import { NotificationBell } from '@/components/shared/NotificationBell'
import { SideNav, type NavItem } from '@/components/shared/SideNav'
import { useAuth } from '@/features/auth/AuthProvider'
import { APP_ICON, gymLogoUrl, useGymProfile } from '@/features/public/api'
import { useNotifications } from './api'
import { useCheckInToasts } from './useCheckInToasts'

// Phones: icon-only bottom bar (Regular for inactive, Fill for the selected tab; aria-label keeps each tab named).
const tabs: Tab[] = [
  { to: '/member/dashboard', label: 'Home', Icon: House },
  { to: '/member/membership', label: 'Plan', Icon: IdentificationCard },
  { to: '/member/attendance', label: 'Attendance', Icon: CalendarCheck },
  { to: '/member/workouts', label: 'Workouts', Icon: Barbell },
  { to: '/member/more', label: 'More', Icon: DotsThreeCircle },
]

// PC: the same destinations plus the ones the phone keeps behind "More", in a left rail.
const railMore: NavItem[] = [
  { to: '/member/trainer', label: 'My trainer', Icon: PersonSimpleRun },
  { to: '/member/nutrition', label: 'Nutrition', Icon: AppleLogo },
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
    { to: '/member/attendance', label: 'Attendance', Icon: CalendarCheck },
    { to: '/member/workouts', label: 'Workouts', Icon: Barbell },
    { to: '/member/occupancy', label: 'Busy', Icon: Gauge },
    { to: '/member/notifications', label: 'Notifications', Icon: Bell, badge: hasUnread },
  ]

  return (
    <GestureShell>
      <SideNav brand={gym?.gym_name ?? 'Gym'} logoUrl={gymLogoUrl(gym) ?? APP_ICON} items={railItems} more={railMore} onSignOut={signOut} />
      <div className="lg:pl-[72px]">
        <div className="relative mx-auto min-h-dvh max-lg:[&>:first-child]:pr-14 max-lg:[&>*:has(>h1)]:pr-14 max-w-md px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 lg:max-w-6xl lg:px-12 lg:pb-16 lg:pt-10">
          <BackButton tabs={tabs} />
          <Outlet />
          <NotificationBell to="/member/notifications" unread={unread} />
        </div>
      </div>
      <BottomTabs tabs={tabs} label="Member" className="max-w-md" />
    </GestureShell>
  )
}
