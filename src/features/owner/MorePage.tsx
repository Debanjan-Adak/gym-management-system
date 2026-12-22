import { MarkrWord } from '@/components/shared/MarkrBrand'
import { Ranking, CalendarX, ChartBar, ChatCircleText, ChatText, ClockCountdown, Fingerprint, Gear, Lock, Megaphone, PersonSimpleRun, QrCode, Receipt, SignOut, Storefront, Ticket, Wallet, Wrench } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { PageHead } from '@/components/kit/PageHead'
import { dangerBtn } from '@/components/shared/Field'
import { countBadge } from '@/components/shared/styles'
import { MenuGroup } from '@/features/reception/MenuGroup'
import { useWaiting } from '@/features/staff/useWaiting'
import { useAuth } from '@/features/auth/AuthProvider'

// One colour per area, the same as in the PC menu (OwnerLayout), so a place is found by its colour before its name.
const areas = [
  { title: 'People', tone: 'lilac', items: [
    { to: '/owner/team', label: 'Team', Icon: PersonSimpleRun },
    { to: '/owner/attendance', label: 'Attendance', Icon: Fingerprint },
    { to: '/owner/registrations', label: 'Registrations', Icon: QrCode },
  ] },
  { title: 'Money', tone: 'orange', items: [
    { to: '/owner/reports', label: 'Reports', Icon: ChartBar },
    { to: '/owner/expenses', label: 'Expenses', Icon: Wallet },
    { to: '/owner/bills', label: 'Bills', Icon: Receipt },
    { to: '/owner/dues', label: 'Dues', Icon: ClockCountdown },
    { to: '/owner/plans', label: 'Plans', Icon: Ticket },
  ] },
  { title: 'Members', tone: 'pink', items: [
    { to: '/owner/messages', label: 'Messages', Icon: ChatText },
    { to: '/owner/complaints', label: 'Complaints', Icon: ChatCircleText },
    { to: '/owner/community', label: 'Community', Icon: Megaphone },
    { to: '/owner/leaderboard', label: 'Leaderboard', Icon: Ranking },
  ] },
  { title: 'Gym', tone: 'yellow', items: [
    { to: '/owner/settings', label: 'Settings', Icon: Gear },
    { to: '/owner/public-profile', label: 'Public profile', Icon: Storefront },
    { to: '/owner/closures', label: 'Holidays', Icon: CalendarX },
    { to: '/owner/equipment', label: 'Equipment', Icon: Wrench },
    { to: '/owner/account', label: 'Password', Icon: Lock },
  ] },
]

/** PC: a row holds three, the rest share the next one, so every row is full. A phone shows lists instead of tiles. */
const fill = (i: number, n: number) => (n % 3 === 0 || (n === 5 && i < 3) ? 'col-span-2' : 'col-span-3')

export default function OwnerMorePage() {
  const { signOut, session } = useAuth()
  const waiting = useWaiting()
  const counts: Record<string, number | undefined> = { '/owner/registrations': waiting?.registrations, '/owner/complaints': waiting?.complaints }
  return (
    <>
      <PageHead title="More" avatar={<MarkrWord className="text-2xl lg:hidden" />} />
      <div className="flex flex-col gap-4 lg:hidden">
        {areas.map((g) => <MenuGroup key={g.title} title={g.title} tone={g.tone} links={g.items.map((t) => ({ ...t, count: counts[t.to] }))} />)}
      </div>
      <div className="hidden gap-8 lg:grid lg:grid-cols-2">
        {areas.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h2 className="mb-2 text-lg font-extrabold leading-6">{g.title}</h2>
            <ul className="grid grid-cols-6 gap-[var(--tile-gap)]">
              {g.items.map((t, i) => (
                <li key={t.to} className={fill(i, g.items.length)}>
                  <Link to={t.to} className={`kit-tone-${g.tone} kit-card kit-press flex h-28 w-full flex-col justify-between gap-2 rounded-[var(--radius-lg)] p-4`}>
                    <span className="text-base font-bold leading-5">{t.label}</span>
                    <span className="flex items-end justify-between gap-2">
                      <t.Icon size={40} weight="fill" className="kit-icon -ml-1" aria-hidden="true" />
                      {!!counts[t.to] && <span className={`${countBadge} !bg-black !text-white`}>{counts[t.to]}<span className="sr-only"> waiting</span></span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <button onClick={signOut} className={`${dangerBtn} mt-6 lg:mx-auto lg:w-64`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
      <p className="mt-2 text-center text-base text-muted-foreground [overflow-wrap:anywhere]">{session?.user.email}</p>
    </>
  )
}
