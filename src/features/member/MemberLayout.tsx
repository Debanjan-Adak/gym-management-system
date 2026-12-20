import {
  AppleLogo, Barbell, Bell, CalendarCheck, ChartLineUp, ChatCircle, ChatCircleText, DotsThreeCircle, House, IdentificationCard, PersonSimpleRun, UserCircle, UsersThree,
} from '@phosphor-icons/react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { BackButton } from '@/components/shared/BackButton'
import { BottomTabs, type Tab } from '@/components/shared/BottomTabs'
import { GestureShell } from '@/components/shared/GestureShell'
import { NotificationBell } from '@/components/shared/NotificationBell'
import { MarkrBrand } from '@/components/shared/MarkrBrand'
import { SideNav, type NavItem } from '@/components/shared/SideNav'
import { useAuth } from '@/features/auth/AuthProvider'
import { APP_ICON, gymLogoUrl, useGymProfile } from '@/features/public/api'
import { useNotifications, useYogaOnly } from './api'
import { GuideChat } from './guide/GuideChat'
import { GuideOverlay } from './guide/GuideOverlay'
import { useCheckInToasts } from './useCheckInToasts'

// Phones: icon-only bottom bar (Regular for inactive, Fill for the selected tab; aria-label keeps each tab named).
const tabs: Tab[] = [
  { to: '/member/dashboard', label: 'Home', Icon: House },
  { to: '/member/membership', label: 'Plan', Icon: IdentificationCard },
  { to: '/member/attendance', label: 'Attendance', Icon: CalendarCheck },
  { to: '/member/workouts', label: 'Workouts', Icon: Barbell },
  { to: '/member/more', label: 'More', Icon: DotsThreeCircle },
]

// Yoga-only members: no workouts, trainer or chat; My progress (measurements) takes the Workouts tab.
const yogaTabs: Tab[] = tabs.map((t) => (t.to === '/member/workouts' ? { to: '/member/progress', label: 'Progress', Icon: ChartLineUp } : t))
const GYM_ONLY = ['/member/workouts', '/member/trainer', '/member/chat']

// PC: the same destinations plus the ones the phone keeps behind "More", in a left rail.
const railMore: NavItem[] = [
  { to: '/member/trainer', label: 'My trainer', Icon: PersonSimpleRun },
  { to: '/member/chat', label: 'Chat', Icon: ChatCircle },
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
  const yoga = useYogaOnly()
  const { pathname } = useLocation()
  const navTabs = yoga ? yogaTabs : tabs
  const more = yoga ? railMore.filter((i) => !GYM_ONLY.includes(i.to)) : railMore
  if (yoga && GYM_ONLY.some((p) => pathname.startsWith(p))) return <Navigate to="/member/dashboard" replace />

  const railItems: NavItem[] = [
    { to: '/member/dashboard', label: 'Home', Icon: House },
    { to: '/member/membership', label: 'Plan', Icon: IdentificationCard },
    { to: '/member/attendance', label: 'Attendance', Icon: CalendarCheck },
    yoga ? { to: '/member/progress', label: 'Progress', Icon: ChartLineUp } : { to: '/member/workouts', label: 'Workouts', Icon: Barbell },
    { to: '/member/nutrition', label: 'Nutrition', Icon: AppleLogo },
    { to: '/member/community', label: 'Community', Icon: UsersThree },
    { to: '/member/notifications', label: 'Notifications', Icon: Bell, badge: hasUnread },
  ]

  return (
    <GestureShell>
      <SideNav brand={gym?.gym_name ?? 'Gym'} logoUrl={gymLogoUrl(gym) ?? APP_ICON} items={railItems} more={more} onSignOut={signOut} />
      <div className="lg:pl-[var(--rail-room)]">
        <MarkrBrand className="max-w-md lg:max-w-none" />
        <div className="relative mx-auto min-h-dvh max-lg:[&>h1:first-child]:pr-[var(--bell-room,3.5rem)] max-lg:[&>*:has(>h1)]:pr-[var(--bell-room,3.5rem)] max-lg:[&>*>*:has(>h1)]:pr-[var(--bell-room,3.5rem)] max-w-md px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 lg:max-w-none lg:px-8 lg:pb-16 lg:pt-12">
          <BackButton tabs={navTabs} />
          <Outlet />
          <NotificationBell to="/member/notifications" unread={unread} />
        </div>
      </div>
      <BottomTabs tabs={navTabs} label="Member" className="max-w-md" />
      <GuideChat />
      <GuideOverlay />
    </GestureShell>
  )
}
