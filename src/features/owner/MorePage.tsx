import { AppleLogo, Sparkle, CalendarX, ChatText, Notepad, UsersFour, Barbell, ChartBar, ClockCountdown, Receipt, PersonSimpleRun, ChatsCircle, ClipboardText, Fingerprint, Gear, Lock, Megaphone, QrCode, SignOut, Storefront, Ticket, UsersThree, Wrench } from '@phosphor-icons/react'
import { primaryBtn } from '@/components/shared/Field'
import { RowLink } from '@/components/shared/RowLink'
import { useAuth } from '@/features/auth/AuthProvider'

/** Grouped by job, each group with its own icon colour (tokens in tokens.css). */
const groups = [
  { title: 'People and entry', tone: '--group-people', items: [
    { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint },
    { to: '/owner/devices', label: 'Fingerprint readers', Icon: Fingerprint },
    { to: '/owner/registrations', label: 'Registrations', Icon: ClipboardText },
    { to: '/owner/invitations', label: 'Invitations', Icon: QrCode },
    { to: '/owner/groups', label: 'Member groups', Icon: UsersFour },
    { to: '/owner/trainers', label: 'Trainers', Icon: PersonSimpleRun },
    { to: '/owner/team', label: 'Team, shifts and pay', Icon: UsersThree },
  ] },
  { title: 'Money', tone: '--group-money', items: [
    { to: '/owner/plans', label: 'Membership plans', Icon: Ticket },
    { to: '/owner/services', label: 'PT plans & services', Icon: Barbell },
    { to: '/owner/billing', label: 'Billing', Icon: Receipt },
    { to: '/owner/dues', label: 'Dues', Icon: ClockCountdown },
    { to: '/owner/reports', label: 'Reports', Icon: ChartBar },
  ] },
  { title: 'Messages', tone: '--group-messages', items: [
    { to: '/owner/messages', label: 'Send messages', Icon: ChatText },
    { to: '/owner/templates', label: 'Message templates', Icon: Notepad },
    { to: '/owner/community', label: 'Community posts', Icon: Megaphone },
    { to: '/owner/chat-logs', label: 'Chat records', Icon: ChatsCircle },
  ] },
  { title: 'Gym', tone: '--group-gym', items: [
    { to: '/owner/equipment', label: 'Equipment and issues', Icon: Wrench },
    { to: '/owner/foods', label: 'Food list', Icon: AppleLogo },
    { to: '/owner/closures', label: 'Holidays and closed days', Icon: CalendarX },
    { to: '/owner/settings', label: 'Gym settings', Icon: Gear },
    { to: '/owner/ai', label: 'markr. Intelligence', Icon: Sparkle },
    { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront },
    { to: '/owner/account', label: 'Account and password', Icon: Lock },
  ] },
]

export default function OwnerMorePage() {
  const { signOut, session } = useAuth()
  return (
    <>
      <h1 className="text-4xl font-black">More</h1>
      <p className="mt-1 text-sm text-muted-foreground">Signed in as {session?.user.email}</p>
      {/* Phones: one column of groups. PC: groups side by side, two per row. */}
      <div className="mt-4 grid gap-6 lg:grid-cols-2 lg:items-start">
        {groups.map((g) => (
          <section key={g.title} aria-labelledby={`more-${g.tone}`}>
            <h2 id={`more-${g.tone}`} className="mb-2 text-lg font-extrabold">{g.title}</h2>
            <ul className="flex flex-col gap-[var(--tile-gap)]">
              {g.items.map((i) => (
                <li key={i.to}>
                  <RowLink {...i} tone={g.tone} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <button onClick={signOut} className={`${primaryBtn} mt-8 inline-flex w-full lg:w-auto lg:px-8 items-center justify-center gap-2`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </>
  )
}
