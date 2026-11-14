import { Barbell, DotsThreeCircle, Gauge, House, IdentificationCard, type Icon } from '@phosphor-icons/react'
import { NavLink, Outlet } from 'react-router'
import { GestureShell } from '@/components/shared/GestureShell'
import { useCheckInToasts } from './useCheckInToasts'

// Phosphor, one family: Regular for inactive, Fill for the selected tab (a shape cue, not just color).
// Icon-only by design (no text under the icons); aria-label keeps each tab named for screen readers.
const tabs: { to: string; label: string; Icon: Icon }[] = [
  { to: '/member/dashboard', label: 'Home', Icon: House },
  { to: '/member/membership', label: 'Plan', Icon: IdentificationCard },
  { to: '/member/occupancy', label: 'Busy', Icon: Gauge },
  { to: '/member/workouts', label: 'Train', Icon: Barbell },
  { to: '/member/more', label: 'More', Icon: DotsThreeCircle },
]

export default function MemberLayout() {
  useCheckInToasts()
  return (
    <GestureShell>
    <div className="mx-auto min-h-dvh max-w-md px-4 pb-28 pt-4">
      <Outlet />
      <nav
        aria-label="Member"
        className="fixed inset-x-0 bottom-0 z-40 mx-auto grid max-w-md grid-cols-5 border-t bg-background pb-[max(env(safe-area-inset-bottom),0.25rem)]"
      >
        {tabs.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={label}
            className={({ isActive }) =>
              `flex min-h-16 items-center justify-center ${isActive ? 'text-foreground' : 'text-muted-foreground'}`
            }
          >
            {({ isActive }) => <Icon size={28} weight={isActive ? 'fill' : 'regular'} aria-hidden="true" />}
          </NavLink>
        ))}
      </nav>
    </div>
    </GestureShell>
  )
}
