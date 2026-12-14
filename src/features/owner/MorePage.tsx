import { CalendarX, ChartBar, ChatText, ClockCountdown, Fingerprint, Gear, Lock, Megaphone, PersonSimpleRun, QrCode, Receipt, SignOut, Storefront, Ticket, Wrench } from '@phosphor-icons/react'
import { primaryBtn } from '@/components/shared/Field'
import { RowLink } from '@/components/shared/RowLink'
import { useAuth } from '@/features/auth/AuthProvider'

/** Grouped by job, each group with its own icon colour (tokens in tokens.css). */
const groups = [
  { title: 'People', tone: '--group-people', items: [
    { to: '/owner/invitations', label: 'Sign-ups', Icon: QrCode },
    { to: '/owner/team', label: 'Team and pay', Icon: PersonSimpleRun },
    { to: '/owner/attendance', label: 'Attendance and readers', Icon: Fingerprint },
  ] },
  { title: 'Money', tone: '--group-money', items: [
    { to: '/owner/bills', label: 'Bills', Icon: Receipt },
    { to: '/owner/dues', label: 'Dues', Icon: ClockCountdown },
    { to: '/owner/reports', label: 'Reports', Icon: ChartBar },
    { to: '/owner/plans', label: 'Plans', Icon: Ticket },
  ] },
  { title: 'Messages', tone: '--group-messages', items: [
    { to: '/owner/messages', label: 'Send messages', Icon: ChatText },
  ] },
  { title: 'Community', tone: '--group-messages', items: [
    { to: '/owner/community', label: 'Community posts', Icon: Megaphone },
  ] },
  { title: 'Gym settings', tone: '--group-gym', items: [
    { to: '/owner/settings', label: 'Gym settings', Icon: Gear },
    { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront },
    { to: '/owner/closures', label: 'Holidays and closed days', Icon: CalendarX },
    { to: '/owner/equipment', label: 'Equipment', Icon: Wrench },
    { to: '/owner/billing', label: 'Bill settings', Icon: Receipt },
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
      <button onClick={signOut} className={`${primaryBtn} mt-8 inline-flex w-full lg:px-8 items-center justify-center gap-2`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </>
  )
}
