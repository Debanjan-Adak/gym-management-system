import { QueryList } from '@/components/shared/QueryState'
import { useEquipment } from './api'

export default function EquipmentPage() {
  const query = useEquipment()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Equipment</h1>
      <QueryList query={query} emptyTitle="Equipment list coming soon.">
        {(items) => (
          <ul className="grid grid-cols-1 gap-[var(--tile-gap)] sm:grid-cols-2">
            {items.map((e) => (
              <li key={e.id} className="cv-auto rounded-[var(--radius-lg)] border bg-card p-5">
                {e.category && <p className="text-xs text-muted-foreground">{e.category}</p>}
                <h2 className="text-lg font-extrabold">{e.name}</h2>
                {(e.brand || e.model) && <p className="text-sm text-muted-foreground">{[e.brand, e.model].filter(Boolean).join(' ')}</p>}
                {e.public_description && <p className="mt-2 text-sm">{e.public_description}</p>}
                {e.status === 'MAINTENANCE' && (
                  <p className="mt-3 inline-block rounded-full bg-tile-sand px-3 py-1 text-xs font-medium text-tile-sand-fg">Under maintenance</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}
