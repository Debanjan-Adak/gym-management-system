import { Barbell, Tag, Ticket, UsersThree } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useGymProfile } from './api'
import { GymCard } from './GymCard'
import { btn } from '@/components/shared/styles'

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
        <Link key={t.to} to={t.to} className="flex min-h-32 flex-col justify-between rounded-[var(--radius-lg)] border bg-card p-4">
          <t.Icon size={24} className="text-muted-foreground" aria-hidden="true" />
          <span className="font-heading text-xl font-bold leading-tight">{t.title}</span>
          <span className="text-sm text-muted-foreground">{t.hint}</span>
        </Link>
      ))}

      <section className="col-span-2 flex items-center justify-between gap-4 rounded-[var(--radius-lg)] border bg-card lg:col-span-4 p-4">
        <p className="font-semibold">Already a member?</p>
        <Link to="/login" className={btn('primary', 'lg')}>Log in</Link>
      </section>
    </div>
  )
}
