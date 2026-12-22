import { SkeletonCard } from '@/components/shared/Skeleton'
import { btn } from '@/components/shared/styles'
import { HoloCard } from './HoloCard'
import type { useMemberCard } from './useMemberCard'

/** The member's card picture, with its loading and error states. */
export function HoloMemberCard({ card }: { card: ReturnType<typeof useMemberCard> }) {
  if (card.broken) {
    return (
      <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
        <p className="font-semibold">Couldn&apos;t load your card</p>
        <button type="button" onClick={card.refetch} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
      </div>
    )
  }
  if (card.loading || !card.draw) return <SkeletonCard className="mx-auto aspect-[1012/638] w-full max-w-md rounded-[var(--radius-lg)]" />
  return <HoloCard key={card.data.colour} draw={card.draw} label={`Member card for ${card.data.name ?? 'member'}`} />
}
