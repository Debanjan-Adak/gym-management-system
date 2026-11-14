import { NavLink, Outlet } from 'react-router'

const tabs = [
  { to: '/member/dashboard', label: 'Home' },
  { to: '/member/membership', label: 'Plan' },
  { to: '/member/occupancy', label: 'Busy' },
  { to: '/member/workouts', label: 'Train' },
  { to: '/member/more', label: 'More' },
]

export default function MemberLayout() {
  return (
    <div className="mx-auto min-h-dvh max-w-md px-4 pb-28 pt-4">
      <Outlet />
      <nav
        aria-label="Member"
        className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-md justify-around border-t bg-background px-2 pt-1 pb-[max(env(safe-area-inset-bottom),0.25rem)]"
      >
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={({ isActive }) =>
              `flex min-h-12 min-w-14 items-center justify-center rounded-full px-3 text-xs ${isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
