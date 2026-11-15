import { Bell, ClipboardText, CurrencyInr, DotsThreeCircle, House, Lock, UsersThree } from '@phosphor-icons/react'
import { NavLink, Outlet } from 'react-router'
import { GestureShell } from '@/components/shared/GestureShell'
import { NotificationBell } from '@/components/shared/NotificationBell'
import { SideNav, type NavItem } from '@/components/shared/SideNav'
import { useAuth } from '@/features/auth/AuthProvider'
import { useGymProfile } from '@/features/public/api'
import { useNotifications } from '../member/api'

// Phones: icon-only bottom bar. PC: the left rail. Each icon keeps an aria-label.
const tabs = [
  { to: '/reception/desk', label: 'Desk', Icon: House },
  { to: '/reception/members', label: 'Members', Icon: UsersThree },
  { to: '/reception/registrations', label: 'Registrations', Icon: ClipboardText },
  { to: '/reception/payments', label: 'Payments', Icon: CurrencyInr },
  { to: '/reception/more', label: 'More', Icon: DotsThreeCircle },
]
const railItems: NavItem[] = tabs.slice(0, 4)
const railMore: NavItem[] = [
  { to: '/reception/notifications', label: 'Notifications', Icon: Bell },
  { to: '/reception/more', label: 'Account', Icon: Lock },
]

export default function ReceptionLayout() {
  const { signOut } = useAuth()
  const { data: gym } = useGymProfile()
  const unread = useNotifications().data?.filter((n) => !n.read_at).length ?? 0

  return (
    <GestureShell>
      <SideNav brand={gym?.gym_name ?? 'Gym'} items={railItems} more={railMore} onSignOut={signOut} />
      <div className="lg:pl-[72px]">
        <div className="relative mx-auto min-h-dvh max-w-3xl px-4 pb-28 pt-4 max-lg:[&>:first-child]:pr-14 lg:max-w-6xl lg:px-12 lg:pb-16 lg:pt-10">
          <Outlet />
          <NotificationBell to="/reception/notifications" unread={unread} />
        </div>
      </div>
      <nav
        aria-label="Reception"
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
