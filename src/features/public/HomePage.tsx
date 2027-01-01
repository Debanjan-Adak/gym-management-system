import { Barbell, Tag, Ticket, UsersThree } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useGymProfile } from './api'
import { GymCard } from './GymCard'

const tiles = [
  { to: '/plans', title: 'Membership plans', hint: 'Prices and durations', Icon: Ticket },
  { to: '/trainers', title: 'Trainers', hint: 'Meet the team', Icon: UsersThree },
  { to: '/equipment', title: 'Equipment', hint: "What's on the floor", Icon: Barbell },
  { to: '/offers', title: 'Offers', hint: 'Current deals', Icon: Tag },
]

export default function HomePage() {
  const { data: gym, isPending, isLoadingError: isError } = useGymProfile()

  if (isPending) return <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" />
  if (isError) return <p role="alert">Couldn't load the gym details. Refresh to try again.</p>

  return (
    <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      <GymCard gym={gym} className="col-span-2 lg:col-span-4" />

      {tiles.map((t) => (
        <Link key={t.to} to={t.to} className="kit-tone-ink kit-card flex min-h-40 flex-col rounded-[var(--radius-lg)] p-4">
          <span className="font-heading text-lg font-extrabold leading-tight">{t.title}</span>
          <span className="mt-1 text-sm text-muted-foreground">{t.hint}</span>
          <t.Icon size={48} weight="fill" className="mt-auto shrink-0" aria-hidden="true" />
        </Link>
      ))}
    </div>
  )
}
