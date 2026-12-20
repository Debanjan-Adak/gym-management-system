import { Ranking, CalendarX, ChartBar, ChatCircleText, ChatText, ClockCountdown, Fingerprint, Gear, Lock, Megaphone, PersonSimpleRun, QrCode, Receipt, SignOut, Storefront, Ticket, Wrench } from '@phosphor-icons/react'
import { dangerBtn } from '@/components/shared/Field'
import { RowLink } from '@/components/shared/RowLink'
import { useAuth } from '@/features/auth/AuthProvider'

/** Grouped by job, each group with its own icon colour (tokens in tokens.css). */
const groups = [
  { title: 'People', tone: '--group-people', items: [
    { to: '/owner/invitations', label: 'Sign-ups', Icon: QrCode, hint: 'Invite people and review new sign-ups' },
    { to: '/owner/team', label: 'Team and pay', Icon: PersonSimpleRun, hint: 'Staff, trainers, receptionists and their pay' },
    { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint, hint: 'Who visited, and the fingerprint readers' },
  ] },
  { title: 'Billing', tone: '--group-money', items: [
    { to: '/owner/bills', label: 'Bills', Icon: Receipt, hint: 'Make bills and record what is paid' },
    { to: '/owner/dues', label: 'Dues', Icon: ClockCountdown, hint: 'See who owes and what ends soon' },
    { to: '/owner/reports', label: 'Reports', Icon: ChartBar, hint: 'Download collections and dues' },
    { to: '/owner/plans', label: 'Plans', Icon: Ticket, hint: 'Set membership, PT and service prices' },
  ] },
  // Talk: every conversation with members and the community, Complaints included.
  { title: 'Talk', tone: '--group-messages', items: [
    { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText, hint: 'Read and answer what members report' },
    { to: '/owner/messages', label: 'Messages', Icon: ChatText, hint: 'Send ready-made messages on WhatsApp' },
    { to: '/owner/community', label: 'Community', Icon: Megaphone, hint: 'Post news to members' },
    { to: '/owner/leaderboard', label: 'Leaderboard', Icon: Ranking, hint: 'Members ranked by days in a row' },
  ] },
  { title: 'Gym settings', tone: '--group-gym', items: [
    { to: '/owner/settings', label: 'Gym settings', Icon: Gear, hint: 'Set the most people the gym holds' },
    { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront, hint: 'Edit what visitors see about the gym' },
    { to: '/owner/closures', label: 'Holidays and closed days', Icon: CalendarX, hint: 'Mark the days the gym is shut' },
    { to: '/owner/equipment', label: 'Equipment', Icon: Wrench, tone: '--group-equipment', hint: 'Add machines and log repairs' },
    { to: '/owner/account', label: 'Account and password', Icon: Lock, hint: 'Change your password' },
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
                  <RowLink {...i} tone={'tone' in i ? i.tone : g.tone} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <button onClick={signOut} className={`${dangerBtn} mt-8 lg:w-full`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
    </>
  )
}
