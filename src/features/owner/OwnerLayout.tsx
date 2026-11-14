import { ChatCircleText, CurrencyInr, DotsThreeCircle, House, UsersThree, type Icon } from '@phosphor-icons/react'
import { NavLink, Outlet } from 'react-router'
import { GestureShell } from '@/components/shared/GestureShell'

// Icon-only bottom bar, same pattern as the member app. Each icon keeps an aria-label.
const tabs: { to: string; label: string; Icon: Icon }[] = [
  { to: '/owner/dashboard', label: 'Overview', Icon: House },
  { to: '/owner/members', label: 'Members', Icon: UsersThree },
  { to: '/owner/payments', label: 'Payments', Icon: CurrencyInr },
  { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/owner/more', label: 'More', Icon: DotsThreeCircle },
]

export default function OwnerLayout() {
  return (
    <GestureShell>
      <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-28 pt-4">
        <Outlet />
        <nav
          aria-label="Owner"
          className="fixed inset-x-0 bottom-0 z-40 mx-auto grid max-w-3xl grid-cols-5 border-t bg-background pb-[max(env(safe-area-inset-bottom),0.25rem)]"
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
      </div>
    </GestureShell>
  )
}
