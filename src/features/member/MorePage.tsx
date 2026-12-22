import { btn } from '@/components/shared/styles'
import { waHref } from '@/lib/contact'
import { useGymProfile } from '@/features/public/api'
import { MarkrWord } from '@/components/shared/MarkrBrand'
import { AppleLogo, Barbell, BowlFood, Bell, ChartLineUp, ChatCircle, ChatCircleText, Gauge, Medal, Ranking, PersonSimpleRun, ShieldCheck, SignOut, UserCircle, UsersThree, WhatsappLogo } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { PageHead } from '@/components/kit/PageHead'
import { dangerBtn } from '@/components/shared/Field'
import { Row, RowGroup } from '@/components/kit/RowGroup'
import { useAuth } from '@/features/auth/AuthProvider'
import { useYogaOnly } from './api'

// The most used, as equal squares. The member card lives on the Plan tab.
const tiles = [
  { to: '/member/leaderboard', label: 'Leaderboard', Icon: Ranking },
  { to: '/member/trainer', label: 'My trainer', Icon: PersonSimpleRun },
  { to: '/member/progress', label: 'Progress', Icon: ChartLineUp },
  { to: '/member/records', label: 'Records', Icon: Medal },
  { to: '/member/nutrition', label: 'Nutrition', Icon: AppleLogo },
  { to: '/member/occupancy', label: 'How busy', Icon: Gauge },
]
const rows = [
  { to: '/member/notifications', label: 'Notifications', Icon: Bell },
  { to: '/member/chat', label: 'Chat', Icon: ChatCircle },
  { to: '/member/community', label: 'Community', Icon: UsersThree },
  { to: '/member/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/member/profile', label: 'Profile', Icon: UserCircle },
  { to: '/member/privacy', label: 'Privacy policy', Icon: ShieldCheck },
]

/** The tile colours, always in this order. */
const TONES = ['orange', 'lilac', 'pink', 'yellow', 'blue', 'brown']

// AI features are not built yet (owner decision). The meal log is built (Nutrition), so it is not listed. No sample content.
const SOON = [
  { title: 'AI workout plan', Icon: Barbell, training: true },
  { title: 'AI diet chart', Icon: BowlFood, training: false },
]

export default function MorePage() {
  const { signOut } = useAuth()
  // Yoga only: no trainer or chat; My progress is already a tab.
  const yoga = useYogaOnly()
  const gym = waHref(useGymProfile().data?.public_phone)
  const hidden = yoga ? ['/member/trainer', '/member/chat', '/member/progress', '/member/leaderboard'] : []
  const shown = tiles.filter((i) => !hidden.includes(i.to))
  return (
    // PC: a readable column, not tiles stretched across the whole screen.
    <div className="lg:max-w-2xl max-lg:[&>header>div:first-child]:pr-[var(--bell-room,3.5rem)]">
      <PageHead title="More" avatar={<MarkrWord className="text-2xl lg:hidden" />} />
      <ul className="grid grid-cols-3 gap-[var(--tile-gap)]">
        {shown.map((item, i) => (
          <li key={item.to}>
            <Link to={item.to} className={`kit-tone-${TONES[i]} kit-card kit-press flex aspect-square h-full w-full flex-col justify-between gap-2 rounded-[var(--radius-lg)] px-1 py-3`}>
              <span className="text-center text-base font-extrabold leading-5">{item.label}</span>
              <item.Icon size={48} weight="fill" aria-hidden="true" className="self-center" />
            </Link>
          </li>
        ))}
      </ul>
      <RowGroup title="Account" className="mt-4">
        {rows.filter((i) => !hidden.includes(i.to)).map((i) => <Row key={i.to} title={i.label} icon={i.Icon} to={i.to} />)}
      </RowGroup>
      {gym && (
        <a href={gym} target="_blank" rel="noreferrer" className={btn('secondary', 'cta', 'mt-6 w-full')}>
          <WhatsappLogo size={24} weight="fill" aria-hidden="true" />WhatsApp the gym
        </a>
      )}
      <button onClick={signOut} className={`${dangerBtn} mt-6 lg:w-full`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
      <RowGroup title="Coming soon" className="mt-4">
        {SOON.filter((x) => !(yoga && x.training)).map((x) => <Row key={x.title} title={x.title} icon={x.Icon} />)}
      </RowGroup>
    </div>
  )
}
