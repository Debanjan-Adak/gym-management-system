import { useLayoutEffect } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useUserId } from '@/features/member/api'
import { useMyYogaTrainer } from '@/features/yoga/yoga-api'
import { useUnreadChats } from '@/features/chat/chat-api'
import { paintMode, rememberYoga } from '@/lib/mode'
import { AppShell } from '@/components/shared/AppShell'
import { type Tab } from '@/components/shared/BottomTabs'
import { type NavItem } from '@/components/shared/SideNav'
import { ChatText, Barbell, CalendarBlank, ChatCircle, DotsThreeCircle, House, Megaphone, Receipt, UsersThree } from '@phosphor-icons/react'

// Phones: icon-only bottom bar. PC: the left rail. Each icon keeps an aria-label.
const tabs: Tab[] = [
  { to: '/trainer/home', label: 'Home', Icon: House },
  { to: '/trainer/clients', label: 'Clients', Icon: UsersThree },
  { to: '/trainer/workouts', label: 'Workouts', Icon: Barbell },
  { to: '/trainer/schedule', label: 'Schedule', Icon: CalendarBlank },
  { to: '/trainer/more', label: 'More', Icon: DotsThreeCircle },
]
const railItems: NavItem[] = [...tabs.slice(0, 4), { to: '/trainer/chat', label: 'Chat', Icon: ChatCircle }, { to: '/trainer/community', label: 'Community', Icon: Megaphone }]
const railMore: NavItem[] = [{ to: '/trainer/messages', label: 'Send messages', Icon: ChatText }, { to: '/trainer/pay', label: 'My pay slip', Icon: Receipt }, { to: '/trainer/more', label: 'Account', Icon: DotsThreeCircle }]

// A trainer who only teaches yoga has no gym clients.
const yogaTabs: Tab[] = [tabs[0], { to: '/trainer/community', label: 'Community', Icon: Megaphone }, tabs[4]]
const GYM_ONLY = ['/trainer/clients', '/trainer/workouts', '/trainer/schedule', '/trainer/chat']

export default function TrainerLayout() {
  const userId = useUserId()
  const { onlyYoga, loading } = useMyYogaTrainer()
  const { pathname } = useLocation()
  // On a phone Chat is under More, so More carries its number.
  const unread = useUnreadChats()
  const counted = <T extends { to: string }>(list: T[], chatAt: string) => list.map((i) => (i.to === chatAt ? { ...i, count: unread } : i))
  useLayoutEffect(() => {
    paintMode(onlyYoga)
    if (!loading) rememberYoga(userId, onlyYoga)
    return () => paintMode(false)
  }, [onlyYoga, loading, userId])
  if (onlyYoga && GYM_ONLY.some((p) => pathname.startsWith(p))) return <Navigate to="/trainer/home" replace />
  return <AppShell label="Trainer" notificationsTo="/trainer/notifications" accountTo="/trainer/more" tabs={onlyYoga ? yogaTabs : counted(tabs, '/trainer/more')} rail={onlyYoga ? yogaTabs.slice(0, 2) : counted(railItems, '/trainer/chat')} more={railMore} />
}
