import {
  PersonSimpleRun, Bell, ChatCircleText, ClipboardText, CurrencyInr, DotsThreeCircle, Fingerprint, Gear, House, Lock, QrCode, Storefront, Ticket, UsersThree, Wrench,
} from '@phosphor-icons/react'
import { NavLink, Outlet } from 'react-router'
import { GestureShell } from '@/components/shared/GestureShell'
import { NotificationBell } from '@/components/shared/NotificationBell'
import { SideNav, type NavItem } from '@/components/shared/SideNav'
import { useAuth } from '@/features/auth/AuthProvider'
import { useGymProfile } from '@/features/public/api'
import { useNotifications } from '../member/api'

// Phones: icon-only bottom bar. Each icon keeps an aria-label.
const tabs = [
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
const railMore: NavItem[] = [
  { to: '/owner/notifications', label: 'Notifications', Icon: Bell },
  { to: '/owner/registrations', label: 'Registrations', Icon: ClipboardText },
  { to: '/owner/trainers', label: 'Trainers', Icon: PersonSimpleRun },
  { to: '/owner/team', label: 'Team', Icon: UsersThree },
  { to: '/owner/equipment', label: 'Equipment', Icon: Wrench },
  { to: '/owner/settings', label: 'Gym settings', Icon: Gear },
  { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront },
  { to: '/owner/account', label: 'Account', Icon: Lock },
]

export default function OwnerLayout() {
  const { signOut } = useAuth()
  const { data: gym } = useGymProfile()
  const unread = useNotifications().data?.filter((n) => !n.read_at).length ?? 0

  return (
    <GestureShell>
      <SideNav brand={gym?.gym_name ?? 'Gym'} items={railItems} more={railMore} onSignOut={signOut} />
      <div className="lg:pl-[72px]">
        <div className="relative mx-auto min-h-dvh max-lg:[&>:first-child]:pr-14 max-w-3xl px-4 pb-28 pt-4 lg:max-w-7xl lg:px-12 lg:pb-16 lg:pt-10">
          <Outlet />
          <NotificationBell to="/owner/notifications" unread={unread} />
        </div>
      </div>
      <nav
        aria-label="Owner"
        className="fixed inset-x-0 bottom-0 z-40 mx-auto grid max-w-3xl grid-cols-5 border-t bg-background pb-[max(env(safe-area-inset-bottom),0.25rem)] lg:hidden"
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
