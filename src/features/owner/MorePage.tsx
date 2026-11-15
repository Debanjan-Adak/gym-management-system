import { PersonSimpleRun, ClipboardText, Fingerprint, Gear, Lock, QrCode, SignOut, Storefront, Ticket, UsersThree, Wrench } from '@phosphor-icons/react'
import { primaryBtn } from '@/components/shared/Field'
import { RowLink } from '@/components/shared/RowLink'
import { useAuth } from '@/features/auth/AuthProvider'

const items = [
  { to: '/owner/attendance', label: 'Attendance and devices', Icon: Fingerprint },
  { to: '/owner/trainers', label: 'Trainers', Icon: PersonSimpleRun },
  { to: '/owner/team', label: 'Team', Icon: UsersThree },
  { to: '/owner/invitations', label: 'Invitations', Icon: QrCode },
  { to: '/owner/registrations', label: 'Registrations', Icon: ClipboardText },
  { to: '/owner/equipment', label: 'Equipment and issues', Icon: Wrench },
  { to: '/owner/plans', label: 'Membership plans', Icon: Ticket },
  { to: '/owner/settings', label: 'Gym settings', Icon: Gear },
  { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront },
  { to: '/owner/account', label: 'Account and password', Icon: Lock },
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
            <RowLink {...i} />
          </li>
        ))}
      </ul>
      <button onClick={signOut} className={`${primaryBtn} mt-6 inline-flex w-full items-center justify-center gap-2`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </>
  )
}
