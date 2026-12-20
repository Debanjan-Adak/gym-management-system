import { ChatText, Barbell, Bell, CalendarBlank, ChatCircle, DotsThreeCircle, House, Megaphone, Receipt, UsersThree } from '@phosphor-icons/react'
import { Outlet } from 'react-router'
import { BackButton } from '@/components/shared/BackButton'
import { BottomTabs, type Tab } from '@/components/shared/BottomTabs'
import { GestureShell } from '@/components/shared/GestureShell'
import { NotificationBell } from '@/components/shared/NotificationBell'
import { MarkrBrand } from '@/components/shared/MarkrBrand'
import { SideNav, type NavItem } from '@/components/shared/SideNav'
import { useAuth } from '@/features/auth/AuthProvider'
import { APP_ICON, gymLogoUrl, useGymProfile } from '@/features/public/api'
import { useNotifications } from '../member/api'

// Phones: icon-only bottom bar. PC: the left rail. Each icon keeps an aria-label.
const tabs: Tab[] = [
  { to: '/trainer/home', label: 'Home', Icon: House },
  { to: '/trainer/clients', label: 'Clients', Icon: UsersThree },
  { to: '/trainer/workouts', label: 'Workouts', Icon: Barbell },
  { to: '/trainer/schedule', label: 'Schedule', Icon: CalendarBlank },
  { to: '/trainer/more', label: 'More', Icon: DotsThreeCircle },
]
const railItems: NavItem[] = [...tabs.slice(0, 4), { to: '/trainer/chat', label: 'Chat', Icon: ChatCircle }, { to: '/trainer/community', label: 'Community', Icon: Megaphone }]
const railMore: NavItem[] = [{ to: '/trainer/messages', label: 'Send messages', Icon: ChatText }, { to: '/trainer/notifications', label: 'Notifications', Icon: Bell }, { to: '/trainer/pay', label: 'My pay slip', Icon: Receipt }, { to: '/trainer/more', label: 'Account', Icon: DotsThreeCircle }]

export default function TrainerLayout() {
  const { signOut } = useAuth()
  const { data: gym } = useGymProfile()
  const unread = useNotifications().data?.filter((n) => !n.read_at).length ?? 0

  return (
    <GestureShell>
      <SideNav brand={gym?.gym_name ?? 'Gym'} logoUrl={gymLogoUrl(gym) ?? APP_ICON} items={railItems} more={railMore} onSignOut={signOut} />
      <div className="lg:pl-[var(--rail-room)]">
        <MarkrBrand className="max-w-3xl lg:max-w-none" />
        <div className="relative mx-auto min-h-dvh max-w-3xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 max-lg:[&>h1:first-child]:pr-[var(--bell-room,3.5rem)] max-lg:[&>*:has(>h1)]:pr-[var(--bell-room,3.5rem)] max-lg:[&>*>*:has(>h1)]:pr-[var(--bell-room,3.5rem)] lg:max-w-none lg:px-8 lg:pb-16 lg:pt-12">
          <BackButton tabs={tabs} />
          <Outlet />
          <NotificationBell to="/trainer/notifications" unread={unread} />
        </div>
      </div>
      <BottomTabs tabs={tabs} label="Trainer" />
    </GestureShell>
  )
}
