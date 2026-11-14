import { QueryList } from '@/components/shared/QueryState'
import { formatDate } from '@/lib/format'
import { useOffers } from './api'

export default function OffersPage() {
  const query = useOffers()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Offers</h1>
      <QueryList query={query} emptyTitle="No offers right now." emptyHint="Check back soon.">
        {(offers) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {offers.map((o) => (
              <li key={o.id} className="cv-auto rounded-[var(--radius-lg)] bg-tile-sand p-5 text-tile-sand-fg">
                <h2 className="text-xl font-extrabold">{o.title}</h2>
                {o.body && <p className="mt-2 text-sm">{o.body}</p>}
                {o.expires_at && <p className="mt-3 text-xs opacity-70">Valid until {formatDate(o.expires_at)}</p>}
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}
