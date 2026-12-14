import { ChartBar, ChatText, Fingerprint, PersonSimpleRun, QrCode, SignOut, Ticket, Wrench } from '@phosphor-icons/react'
import { primaryBtn } from '@/components/shared/Field'
import { RowLink } from '@/components/shared/RowLink'
import { useAuth } from '@/features/auth/AuthProvider'

/** Grouped by job, each group with its own icon colour (tokens in tokens.css). */
const groups = [
  { title: 'People', tone: '--group-people', items: [
    { to: '/owner/invitations', label: 'Sign-ups', Icon: QrCode },
    { to: '/owner/attendance', label: 'Attendance and readers', Icon: Fingerprint },
    { to: '/owner/team', label: 'Team and pay', Icon: PersonSimpleRun },
  ] },
  { title: 'Money', tone: '--group-money', items: [
    { to: '/owner/plans', label: 'Plans', Icon: Ticket },
    { to: '/owner/payments', label: 'Payments, bills, dues and reports', Icon: ChartBar },
  ] },
  { title: 'Gym', tone: '--group-gym', items: [
    { to: '/owner/messages', label: 'Messages and community', Icon: ChatText },
    { to: '/owner/equipment', label: 'Equipment, closed days and settings', Icon: Wrench },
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
