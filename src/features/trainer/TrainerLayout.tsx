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

export default function TrainerLayout() {
  return <AppShell label="Trainer" notificationsTo="/trainer/notifications" accountTo="/trainer/more" tabs={tabs} rail={railItems} more={railMore} />
}
