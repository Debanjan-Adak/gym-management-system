import { Photo } from '@/components/shared/Photo'
import { QueryList } from '@/components/shared/QueryState'
import { equipmentImageUrl, useEquipment } from './api'
import { photoCredit } from './photo-credits'

export default function EquipmentPage() {
  const query = useEquipment()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Equipment</h1>
      <QueryList query={query} emptyTitle="Equipment list coming soon">
        {(items) => (
          <ul className="grid grid-cols-1 gap-[var(--tile-gap)] sm:grid-cols-2">
            {items.map((e) => (
              <li key={e.id} className="cv-auto rounded-[var(--radius-lg)] border bg-card p-4">
                <div className="flex items-start gap-4">
                  {e.image_path && <Photo src={equipmentImageUrl(e.image_path)!} alt="" loading="lazy" width={64} height={64} className="size-16 shrink-0 rounded-[var(--radius-md)] bg-secondary object-cover" />}
                  <div className="min-w-0">
                    {e.category && <p className="text-xs text-muted-foreground">{e.category}</p>}
                    <h2 className="text-lg font-extrabold">{e.name}</h2>
                    {(e.brand || e.model) && <p className="text-sm text-muted-foreground">{[e.brand, e.model].filter(Boolean).join(' ')}</p>}
                  </div>
                </div>
                {e.public_description && <p className="mt-2 text-sm">{e.public_description}</p>}
                {photoCredit(e.image_path) && (
                  <a href={photoCredit(e.image_path)!.page} target="_blank" rel="noreferrer" className="mt-3 block text-xs text-muted-foreground underline-offset-2 hover:underline">{photoCredit(e.image_path)!.text}</a>
                )}
                {e.status === 'MAINTENANCE' && (
                  <p className="mt-3 inline-flex h-8 items-center rounded-full bg-[var(--status-maintenance)] px-3 text-base font-bold text-[var(--status-maintenance-fg)]">Under maintenance</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}
