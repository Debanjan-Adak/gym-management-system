import { Ranking, CalendarX, ChartBar, ChatCircleText, ChatText, ClockCountdown, Fingerprint, Gear, Lock, Megaphone, PersonSimpleRun, QrCode, Receipt, SignOut, Storefront, Ticket, Wrench } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { PageHead } from '@/components/kit/PageHead'
import { Row, RowGroup } from '@/components/kit/RowGroup'
import { dangerBtn } from '@/components/shared/Field'
import { useAuth } from '@/features/auth/AuthProvider'

// The most used, as equal squares.
const tiles = [
  { to: '/owner/team', label: 'Team', Icon: PersonSimpleRun },
  { to: '/owner/plans', label: 'Plans', Icon: Ticket },
  { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint },
  { to: '/owner/invitations', label: 'Registrations', Icon: QrCode },
  { to: '/owner/messages', label: 'Messages', Icon: ChatText },
  { to: '/owner/reports', label: 'Reports', Icon: ChartBar },
]

/** The tile colours, always in this order. */
const TONES = ['orange', 'lilac', 'pink', 'yellow', 'blue', 'brown']

const groups = [
  { title: 'Money', items: [
    { to: '/owner/bills', label: 'Bills', Icon: Receipt },
    { to: '/owner/dues', label: 'Dues', Icon: ClockCountdown },
  ] },
  { title: 'Members', items: [
    { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText },
    { to: '/owner/community', label: 'Community', Icon: Megaphone },
    { to: '/owner/leaderboard', label: 'Leaderboard', Icon: Ranking },
  ] },
  { title: 'Gym', items: [
    { to: '/owner/settings', label: 'Gym settings', Icon: Gear },
    { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront },
    { to: '/owner/closures', label: 'Holidays', Icon: CalendarX },
    { to: '/owner/equipment', label: 'Equipment', Icon: Wrench },
    { to: '/owner/account', label: 'Password', Icon: Lock },
  ] },
]

export default function OwnerMorePage() {
  const { signOut, session } = useAuth()
  return (
    <>
      <PageHead title="More" />
      <ul className="grid grid-cols-3 gap-[var(--tile-gap)] lg:grid-cols-6">
        {tiles.map((t, i) => (
          <li key={t.to}>
            <Link to={t.to} className={`kit-tone-${TONES[i]} kit-card kit-press flex aspect-square h-full w-full flex-col justify-between gap-2 rounded-[var(--radius-lg)] px-1 py-3`}>
              <span className="text-center text-base font-extrabold leading-5">{t.label}</span>
              <t.Icon size={48} weight="fill" aria-hidden="true" className="self-center" />
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {groups.map((g) => (
          <RowGroup key={g.title} title={g.title}>
            {g.items.map((i) => <Row key={i.to} title={i.label} icon={i.Icon} to={i.to} />)}
          </RowGroup>
        ))}
      </div>
      <button onClick={signOut} className={`${dangerBtn} mt-6 lg:w-full`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
      <p className="mt-2 text-center text-base text-muted-foreground [overflow-wrap:anywhere]">{session?.user.email}</p>
    </>
  )
}
