import { Link, NavLink, Outlet } from 'react-router'
import { GestureShell } from '@/components/shared/GestureShell'
import { useGymProfile } from './api'

const links = [
  { to: '/plans', label: 'Plans' },
  { to: '/trainers', label: 'Trainers' },
  { to: '/equipment', label: 'Equipment' },
  { to: '/offers', label: 'Offers' },
]

export default function PublicLayout() {
  const { data: gym } = useGymProfile()
  return (
    <GestureShell>
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col lg:max-w-5xl px-4 pb-10 pt-4">
      <header className="flex items-center justify-between gap-3 rounded-[var(--radius-pill)] border px-5">
        <Link to="/" className="inline-flex min-h-12 items-center font-heading text-xl font-bold">
          {gym?.gym_name ?? 'Gym'}
        </Link>
        <Link to="/login" className="inline-flex min-h-12 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">
          Log in
        </Link>
      </header>

      <nav aria-label="Sections" className="mt-3 flex flex-wrap gap-2">
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            className={({ isActive }) =>
              `inline-flex min-h-12 flex-1 items-center justify-center rounded-full border px-3 text-sm ${isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`
            }
          >
            {l.label}
          </NavLink>
        ))}
      </nav>

      <main className="mt-6 flex-1">
        <Outlet />
      </main>

      <footer className="mt-10 text-sm text-[var(--text-faint)]">
        {gym && [gym.address, gym.city, gym.state].filter(Boolean).join(', ')}
      </footer>
    </div>
    </GestureShell>
  )
}
