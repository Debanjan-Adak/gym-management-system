import { AppleLogo, Bell, ChartLineUp, ChatCircle, ChatCircleText, Gauge, IdentificationCard, Medal, Ranking, PersonSimpleRun, ShieldCheck, SignOut, UserCircle, UsersThree } from '@phosphor-icons/react'
import { dangerBtn } from '@/components/shared/Field'
import { RowLink } from '@/components/shared/RowLink'
import { useAuth } from '@/features/auth/AuthProvider'
import { useYogaOnly } from './api'

const items = [
  { to: '/member/notifications', label: 'Notifications', Icon: Bell },
  { to: '/member/card', label: 'Member card', Icon: IdentificationCard },
  { to: '/member/occupancy', label: 'How busy', Icon: Gauge },
  { to: '/member/trainer', label: 'My trainer', Icon: PersonSimpleRun },
  { to: '/member/progress', label: 'My progress', Icon: ChartLineUp },
  { to: '/member/records', label: 'Personal records', Icon: Medal },
  { to: '/member/leaderboard', label: 'Streak leaderboard', Icon: Ranking },
  { to: '/member/nutrition', label: 'Nutrition', Icon: AppleLogo },
  { to: '/member/chat', label: 'Chat', Icon: ChatCircle },
  { to: '/member/community', label: 'Community', Icon: UsersThree },
  { to: '/member/complaints', label: 'Complaints', Icon: ChatCircleText },
  { to: '/member/profile', label: 'Profile', Icon: UserCircle },
  { to: '/member/privacy', label: 'Privacy policy', Icon: ShieldCheck },
]

export default function MorePage() {
  const { signOut } = useAuth()
  // Yoga only: no trainer or chat; My progress is already a tab.
  const yoga = useYogaOnly()
  const shown = yoga ? items.filter((i) => !['/member/trainer', '/member/chat', '/member/progress', '/member/leaderboard'].includes(i.to)) : items
  return (
    // PC: a readable column, not rows and fields stretched across the whole screen.
    <>
      <h1 className="text-4xl font-black">More</h1>
      <div className="lg:max-w-2xl">
      <ul className="mt-4 flex flex-col gap-[var(--tile-gap)]">
        {shown.map((i) => (
          <li key={i.to}>
            <RowLink {...i} />
          </li>
        ))}
      </ul>
      <button onClick={signOut} className={`${dangerBtn} mt-6 lg:w-full`}>
        <SignOut size={20} aria-hidden="true" />
        Log out
      </button>
      </div>
    </>
  )
}
