import { CalendarX, ChatText, Notepad, UsersFour, Barbell, ChartBar, ClockCountdown, Receipt, PersonSimpleRun, ChatsCircle, ClipboardText, Fingerprint, Gear, Lock, Megaphone, QrCode, SignOut, Storefront, Ticket, UsersThree, Wrench } from '@phosphor-icons/react'
import { primaryBtn } from '@/components/shared/Field'
import { RowLink } from '@/components/shared/RowLink'
import { useAuth } from '@/features/auth/AuthProvider'

const items = [
  { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint },
  { to: '/owner/devices', label: 'Fingerprint readers', Icon: Fingerprint },
  { to: '/owner/trainers', label: 'Trainers', Icon: PersonSimpleRun },
  { to: '/owner/team', label: 'Team', Icon: UsersThree },
  { to: '/owner/invitations', label: 'Invitations', Icon: QrCode },
  { to: '/owner/registrations', label: 'Registrations', Icon: ClipboardText },
  { to: '/owner/equipment', label: 'Equipment and issues', Icon: Wrench },
  { to: '/owner/community', label: 'Community posts', Icon: Megaphone },
  { to: '/owner/chat-logs', label: 'Chat records', Icon: ChatsCircle },
  { to: '/owner/plans', label: 'Membership plans', Icon: Ticket },
  { to: '/owner/services', label: 'PT plans & services', Icon: Barbell },
  { to: '/owner/billing', label: 'Billing', Icon: Receipt },
  { to: '/owner/dues', label: 'Dues', Icon: ClockCountdown },
  { to: '/owner/reports', label: 'Reports', Icon: ChartBar },
  { to: '/owner/messages', label: 'Send messages', Icon: ChatText },
  { to: '/owner/templates', label: 'Message templates', Icon: Notepad },
  { to: '/owner/groups', label: 'Member groups', Icon: UsersFour },
  { to: '/owner/closures', label: 'Holidays / closed days', Icon: CalendarX },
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
