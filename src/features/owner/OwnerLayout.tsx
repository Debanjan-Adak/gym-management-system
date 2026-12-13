import {
  AppleLogo, CalendarX, ChatText, Notepad, PersonSimpleRun, Barbell, ChartBar, ChatCircleText, ClockCountdown, Receipt, ChatsCircle, ClipboardText, CurrencyInr, DotsThreeCircle, Fingerprint, Gear, House, Lock, Megaphone, QrCode, Storefront, Ticket, UsersFour, UsersThree, Wrench,
} from '@phosphor-icons/react'
import { Outlet, useLocation } from 'react-router'
import { BackButton } from '@/components/shared/BackButton'
import { BottomTabs, type Tab } from '@/components/shared/BottomTabs'
import { GestureShell } from '@/components/shared/GestureShell'
import { NotificationBell } from '@/components/shared/NotificationBell'
import { MarkrBrand } from '@/components/shared/MarkrBrand'
import { SideNav, type NavItem } from '@/components/shared/SideNav'
import { useAuth } from '@/features/auth/AuthProvider'
import { APP_ICON, gymLogoUrl, useGymProfile } from '@/features/public/api'
import { useNotifications } from '../member/api'
import { MarkrChat } from './MarkrChat'

// Phones: icon-only bottom bar. Each icon keeps an aria-label.
const tabs: Tab[] = [
  { to: '/owner/dashboard', label: 'Overview', Icon: House },
  { to: '/owner/members', label: 'Members', Icon: UsersThree },
  { to: '/owner/payments', label: 'Payments', Icon: CurrencyInr },
  { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/owner/more', label: 'More', Icon: DotsThreeCircle },
]

// PC: the main areas in a left rail, everything else behind "More" like Instagram.
const railItems: NavItem[] = [
  { to: '/owner/dashboard', label: 'Overview', Icon: House },
  { to: '/owner/members', label: 'Members', Icon: UsersThree },
  { to: '/owner/payments', label: 'Payments', Icon: CurrencyInr },
  { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint },
  { to: '/owner/plans', label: 'Plans', Icon: Ticket },
  { to: '/owner/invitations', label: 'Invitations', Icon: QrCode },
]
// Same groups and order as the phone More page; notifications live on the bell, not here.
const railMore: NavItem[] = [
  { to: '/owner/devices', label: 'Fingerprint readers', Icon: Fingerprint },
  { to: '/owner/registrations', label: 'Registrations', Icon: ClipboardText },
  { to: '/owner/groups', label: 'Member groups', Icon: UsersFour },
  { to: '/owner/trainers', label: 'Trainers', Icon: PersonSimpleRun },
  { to: '/owner/team', label: 'Team, shifts and pay', Icon: UsersThree },
  { to: '/owner/services', label: 'PT plans & services', Icon: Barbell },
  { to: '/owner/billing', label: 'Billing', Icon: Receipt },
  { to: '/owner/dues', label: 'Dues', Icon: ClockCountdown },
  { to: '/owner/reports', label: 'Reports', Icon: ChartBar },
  { to: '/owner/messages', label: 'Send messages', Icon: ChatText },
  { to: '/owner/templates', label: 'Message templates', Icon: Notepad },
  { to: '/owner/community', label: 'Community', Icon: Megaphone },
  { to: '/owner/chat-logs', label: 'Chat records', Icon: ChatsCircle },
  { to: '/owner/equipment', label: 'Equipment', Icon: Wrench },
  { to: '/owner/foods', label: 'Food list', Icon: AppleLogo },
  { to: '/owner/closures', label: 'Holidays and closed days', Icon: CalendarX },
  { to: '/owner/settings', label: 'Gym settings', Icon: Gear },
  { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront },
  { to: '/owner/account', label: 'Account', Icon: Lock },
]

export default function OwnerLayout() {
  const { signOut } = useAuth()
  const { data: gym } = useGymProfile()
  const unread = useNotifications().data?.filter((n) => !n.read_at).length ?? 0
  // Members has its own two header buttons (+ and ...), so the bell steps aside there and frees the title row.
  const bell = useLocation().pathname !== '/owner/members'

  return (
    <GestureShell>
      <SideNav brand={gym?.gym_name ?? 'Gym'} logoUrl={gymLogoUrl(gym) ?? APP_ICON} items={railItems} more={railMore} onSignOut={signOut} />
      <div className="lg:pl-[72px]">
        <MarkrBrand className="max-w-3xl lg:max-w-7xl" />
        <div className={`relative mx-auto min-h-dvh ${bell ? 'max-lg:[&>:first-child]:pr-14 max-lg:[&>*:has(>h1)]:pr-14' : ''} max-w-3xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4 lg:max-w-7xl lg:px-12 lg:pb-16 lg:pt-10`}>
          <BackButton tabs={tabs} />
          <Outlet />
          {bell && <NotificationBell to="/owner/notifications" unread={unread} />}
        </div>
      </div>
      <BottomTabs tabs={tabs} label="Owner" />
      <MarkrChat />
    </GestureShell>
  )
}
