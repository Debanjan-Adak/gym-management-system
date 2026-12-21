import {
  AppleLogo, Barbell, CalendarCheck, ChartLineUp, ChatCircle, ChatCircleText, DotsThreeCircle, House, IdentificationCard, PersonSimpleRun, UserCircle, UsersThree,
} from '@phosphor-icons/react'
import { Navigate, useLocation } from 'react-router'
import { AppShell } from '@/components/shared/AppShell'
import { type Tab } from '@/components/shared/BottomTabs'
import { type NavItem } from '@/components/shared/SideNav'
import { useYogaOnly } from './api'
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
  const yoga = useYogaOnly()
  const { pathname } = useLocation()
  const navTabs = yoga ? yogaTabs : tabs
  const more = yoga ? railMore.filter((i) => !GYM_ONLY.includes(i.to)) : railMore
  if (yoga && GYM_ONLY.some((p) => pathname.startsWith(p))) return <Navigate to="/member/dashboard" replace />

  const rail: NavItem[] = [
    { to: '/member/dashboard', label: 'Home', Icon: House },
    { to: '/member/membership', label: 'Plan', Icon: IdentificationCard },
    { to: '/member/attendance', label: 'Attendance', Icon: CalendarCheck },
    yoga ? { to: '/member/progress', label: 'Progress', Icon: ChartLineUp } : { to: '/member/workouts', label: 'Workouts', Icon: Barbell },
    { to: '/member/nutrition', label: 'Nutrition', Icon: AppleLogo },
    { to: '/member/community', label: 'Community', Icon: UsersThree },
  ]

  return (
    <AppShell label="Member" notificationsTo="/member/notifications" tabs={navTabs} rail={rail} more={more} narrow>
      <GuideChat />
      <GuideOverlay />
    </AppShell>
  )
}
