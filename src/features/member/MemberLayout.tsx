import {
  AppleLogo, Barbell, CalendarCheck, ChartLineUp, ChatCircle, ChatCircleText, DotsThreeCircle, FlowerLotus, House, IdentificationCard, PersonSimpleRun, UserCircle, UsersThree,
} from '@phosphor-icons/react'
import { Navigate, useLocation } from 'react-router'
import { useLayoutEffect } from 'react'
import { AppShell } from '@/components/shared/AppShell'
import { type Tab } from '@/components/shared/BottomTabs'
import { type NavItem } from '@/components/shared/SideNav'
import { paintMode, rememberYoga, useMode } from '@/lib/mode'
import { useUserId, useYoga } from './api'
import { useUnreadChats } from '@/features/chat/chat-api'
import { useWorkoutsToAnswer } from './workouts-waiting'
import { useCheckInToasts } from './useCheckInToasts'

// Phones: icon-only bottom bar (Regular for inactive, Fill for the selected tab; aria-label keeps each tab named).
const tabs: Tab[] = [
  { to: '/member/dashboard', label: 'Home', Icon: House },
  { to: '/member/workouts', label: 'Workouts', Icon: Barbell },
  { to: '/member/attendance', label: 'Attendance', Icon: CalendarCheck },
  { to: '/member/membership', label: 'Plan', Icon: IdentificationCard },
  { to: '/member/more', label: 'More', Icon: DotsThreeCircle },
]

// Yoga mode: no workouts, records, trainer or chat; My progress (measurements) takes the Workouts tab.
const yogaTabs: Tab[] = tabs.map((t) => (t.to === '/member/workouts' ? { to: '/member/progress', label: 'Progress', Icon: ChartLineUp } : t))
const GYM_ONLY = ['/member/workouts', '/member/records', '/member/trainer', '/member/chat']

// PC: the same destinations plus the ones the phone keeps behind "More", in a left rail.
const railMore: NavItem[] = [
  { to: '/member/trainer', label: 'My trainer', Icon: PersonSimpleRun },
  { to: '/member/chat', label: 'Chat', Icon: ChatCircle },
  { to: '/member/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/member/profile', label: 'Profile', Icon: UserCircle },
]

export default function MemberLayout() {
  useCheckInToasts()
  const userId = useUserId()
  const { yoga, canSwitch, loading } = useYoga()
  const setMode = useMode((s) => s.set)
  const { pathname } = useLocation()
  const gymPage = GYM_ONLY.some((p) => pathname.startsWith(p))
  // On a phone Chat is under More, so More carries its number.
  const workouts = useWorkoutsToAnswer(!yoga)
  const unread = useUnreadChats()
  const navTabs = yoga ? yogaTabs : tabs.map((t) => (t.to === '/member/workouts' ? { ...t, count: workouts } : t.to === '/member/more' ? { ...t, count: unread } : t))
  // The PC rail has no More, so a member who can switch gets a way to it.
  const more = [
    ...(yoga ? railMore.filter((i) => !GYM_ONLY.includes(i.to)) : railMore.map((i) => (i.to === '/member/chat' ? { ...i, count: unread } : i))),
    ...(canSwitch ? [{ to: '/member/more', label: 'Gym or yoga', Icon: FlowerLotus }] : []),
  ]
  // Lavender while the member app is up; logging out or another role on this phone is orange again.
  useLayoutEffect(() => {
    paintMode(yoga)
    if (!loading) rememberYoga(userId, yoga)
    return () => paintMode(false)
  }, [yoga, loading, userId])
  // A gym page opened on gym + yoga (from a notification, say) switches back to gym. Only on arriving at the page.
  useLayoutEffect(() => {
    if (yoga && canSwitch && gymPage) setMode('gym')
  }, [pathname, canSwitch])
  if (yoga && gymPage) return loading || canSwitch ? null : <Navigate to="/member/dashboard" replace />

  const rail: NavItem[] = [
    { to: '/member/dashboard', label: 'Home', Icon: House },
    yoga ? { to: '/member/progress', label: 'Progress', Icon: ChartLineUp } : { to: '/member/workouts', label: 'Workouts', Icon: Barbell, count: workouts },
    { to: '/member/attendance', label: 'Attendance', Icon: CalendarCheck },
    { to: '/member/membership', label: 'Plan', Icon: IdentificationCard },
    { to: '/member/nutrition', label: 'Nutrition', Icon: AppleLogo },
    { to: '/member/community', label: 'Community', Icon: UsersThree },
  ]

  return (
    <AppShell label="Member" notificationsTo="/member/notifications" accountTo="/member/profile" tabs={navTabs} rail={rail} more={more} narrow />
  )
}
