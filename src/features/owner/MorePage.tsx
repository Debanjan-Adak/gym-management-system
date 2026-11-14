import { Link } from 'react-router'
import { primaryBtn } from '@/components/shared/Field'
import { useAuth } from '@/features/auth/AuthProvider'

const items = [
  { to: '/owner/attendance', label: 'Attendance and devices' },
  { to: '/owner/team', label: 'Team' },
  { to: '/owner/registrations', label: 'Registrations' },
  { to: '/owner/equipment', label: 'Equipment and issues' },
  { to: '/owner/plans', label: 'Membership plans' },
  { to: '/owner/settings', label: 'Gym settings' },
  { to: '/owner/public-profile', label: 'Public profile' },
  { to: '/owner/account', label: 'Account and password' },
]

export default function OwnerMorePage() {
  const { signOut, session } = useAuth()
  return (
    <>
      <h1 className="text-4xl font-black">More</h1>
      <p className="mt-1 text-sm text-muted-foreground">Signed in as {session?.user.email}</p>
      <ul className="mt-4 flex flex-col gap-[var(--tile-gap)]">
        {items.map((i) => (
          <li key={i.to}>
            <Link to={i.to} className="flex min-h-14 items-center rounded-[var(--radius-lg)] border bg-card px-5 font-semibold">{i.label}</Link>
          </li>
        ))}
      </ul>
      <button onClick={signOut} className={`${primaryBtn} mt-6 w-full`}>Log out</button>
    </>
  )
}
