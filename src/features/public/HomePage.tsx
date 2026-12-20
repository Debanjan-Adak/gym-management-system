import { Barbell, Tag, Ticket, UsersThree } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useGymProfile } from './api'

const tiles = [
  { to: '/plans', title: 'Membership plans', hint: 'Prices and durations', Icon: Ticket },
  { to: '/trainers', title: 'Trainers', hint: 'Meet the team', Icon: UsersThree },
  { to: '/equipment', title: 'Equipment', hint: "What's on the floor", Icon: Barbell },
  { to: '/offers', title: 'Offers', hint: 'Current deals', Icon: Tag },
]

export default function HomePage() {
  const { data: gym, isPending, isError } = useGymProfile()

  if (isPending) return <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" />
  if (isError) return <p role="alert">Couldn't load the gym details. Refresh to try again.</p>

  const contact = [gym?.public_phone, gym?.public_email].filter(Boolean)

  return (
    <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
      <section className="col-span-2 rounded-[var(--radius-lg)] bg-tile-paper lg:col-span-4 p-6 text-tile-paper-fg">
        <h1 className="text-5xl font-black leading-[0.95]">{gym?.gym_name ?? 'Welcome'}</h1>
        {gym?.description && <p className="mt-4 max-w-prose">{gym.description}</p>}
        {(gym?.address || gym?.city) && (
          <p className="mt-4 text-sm opacity-70">{[gym.address, gym.city, gym.state, gym.postal_code].filter(Boolean).join(', ')}</p>
        )}
        {contact.length > 0 && <p className="mt-1 text-sm opacity-70">{contact.join(' · ')}</p>}
      </section>

      {tiles.map((t) => (
        <Link key={t.to} to={t.to} className="flex min-h-32 flex-col justify-between rounded-[var(--radius-lg)] border bg-card p-4">
          <t.Icon size={24} className="text-muted-foreground" aria-hidden="true" />
          <span className="font-heading text-xl font-bold leading-tight">{t.title}</span>
          <span className="text-sm text-muted-foreground">{t.hint}</span>
        </Link>
      ))}

      <section className="col-span-2 flex items-center justify-between gap-4 rounded-[var(--radius-lg)] bg-[var(--occ-high-bg)] lg:col-span-4 p-4 text-[var(--occ-fg)]">
        <p className="font-semibold">Already a member?</p>
        <Link to="/login" className="inline-flex min-h-12 items-center rounded-full bg-black px-4 text-sm font-semibold text-white">Log in</Link>
      </section>
    </div>
  )
}
