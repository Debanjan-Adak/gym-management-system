import { AppleLogo, Bell, ChartLineUp, ChatCircle, ChatCircleText, Gauge, Medal, Ranking, PersonSimpleRun, ShieldCheck, SignOut, UserCircle, UsersThree } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { dangerBtn } from '@/components/shared/Field'
import { TONE } from '@/components/shared/StatTile'
import { useAuth } from '@/features/auth/AuthProvider'
import { useYogaOnly } from './api'

// Training, then the gym, then the account. The member card lives on the Plan tab.
const groups = [
  [
    { to: '/member/trainer', label: 'My trainer', Icon: PersonSimpleRun },
    { to: '/member/progress', label: 'My progress', Icon: ChartLineUp },
    { to: '/member/records', label: 'Personal records', Icon: Medal },
    { to: '/member/leaderboard', label: 'Streak leaderboard', Icon: Ranking },
    { to: '/member/nutrition', label: 'Nutrition', Icon: AppleLogo },
    { to: '/member/occupancy', label: 'How busy', Icon: Gauge },
  ],
  [
    { to: '/member/notifications', label: 'Notifications', Icon: Bell },
    { to: '/member/chat', label: 'Chat', Icon: ChatCircle },
    { to: '/member/community', label: 'Community', Icon: UsersThree },
    { to: '/member/complaints', label: 'Complaints', Icon: ChatCircleText },
  ],
  [
    { to: '/member/profile', label: 'Profile', Icon: UserCircle },
    { to: '/member/privacy', label: 'Privacy policy', Icon: ShieldCheck },
  ],
]

/** The tile colours, always in this order. */
const TONES = [TONE.refOrange, TONE.refLilac, TONE.refPink, TONE.refYellow, TONE.refBlue, TONE.refBrown]

export default function MorePage() {
  const { signOut } = useAuth()
  // Yoga only: no trainer or chat; My progress is already a tab.
  const yoga = useYogaOnly()
  const hidden = yoga ? ['/member/trainer', '/member/chat', '/member/progress', '/member/leaderboard'] : []
  const shown = groups.map((g) => g.filter((i) => !hidden.includes(i.to)))
  const order = shown.flat()
  return (
    // PC: a readable column, not tiles stretched across the whole screen.
    <>
      <h1 className="text-4xl font-black">More</h1>
      <div className="lg:max-w-2xl">
        <div className="mt-4 flex flex-col gap-6">
          {shown.map((group) => (
            // Two across on phones: "Notifications" at 16px does not fit a third of 360px.
            <ul key={group[0].to} className="grid grid-cols-2 gap-[var(--tile-gap)] sm:grid-cols-3">
              {group.map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className={`flex h-full min-h-32 flex-col justify-between gap-4 rounded-[var(--radius-lg)] p-4 transition-transform duration-[var(--dur-press)] active:scale-[0.97] motion-reduce:transition-none ${TONES[order.indexOf(item) % TONES.length]}`}>
                    <span className="break-words text-base font-extrabold leading-6">{item.label}</span>
                    <item.Icon size={32} weight="fill" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
        <button onClick={signOut} className={`${dangerBtn} mt-6 lg:w-full`}>
          <SignOut size={20} aria-hidden="true" />
          Log out
        </button>
      </div>
    </>
  )
}
