import { Link } from 'react-router'
import { primaryBtn } from '@/components/shared/Field'
import { useAuth } from '@/features/auth/AuthProvider'

const items = [
  { to: '/member/notifications', label: 'Notifications' },
  { to: '/member/attendance', label: 'Attendance' },
  { to: '/member/trainer', label: 'My trainer' },
  { to: '/member/chat', label: 'Chat' },
  { to: '/member/community', label: 'Community' },
  { to: '/member/complaints', label: 'Complaints' },
  { to: '/member/profile', label: 'Profile' },
]

export default function MorePage() {
  const { signOut } = useAuth()
  return (
    <>
      <h1 className="text-4xl font-black">More</h1>
      <ul className="mt-4 flex flex-col gap-[var(--tile-gap)]">
        {items.map((i) => (
          <li key={i.to}>
            <Link to={i.to} className="flex min-h-14 items-center rounded-[var(--radius-lg)] border bg-card px-5 font-semibold">
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
      <button onClick={signOut} className={`${primaryBtn} mt-6 w-full`}>Log out</button>
    </>
  )
}
