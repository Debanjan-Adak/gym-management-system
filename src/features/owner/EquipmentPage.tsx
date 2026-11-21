import { StatGridSkeleton } from '@/components/shared/Skeleton'
import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { formatAgo } from '@/lib/format'
import { equipmentImageUrl } from '@/features/public/api'
import { useEquipmentAndIssues } from './api'

export const EQUIPMENT_STATUS = { AVAILABLE: 'Available', MAINTENANCE: 'Maintenance', RETIRED: 'Retired' } as const

// Under repair: a solid orange tile. Retired: no fill, border only. Available: the usual card.
const TILE = {
  AVAILABLE: 'border bg-card',
  MAINTENANCE: 'bg-[var(--status-maintenance)] text-[var(--status-maintenance-fg)]',
  RETIRED: 'border border-[var(--border-strong)]',
} as const
const CHIP = {
  AVAILABLE: 'bg-[var(--success)] text-black',
  MAINTENANCE: 'bg-[var(--status-maintenance-fg)] text-[var(--status-maintenance)]',
  RETIRED: 'bg-secondary',
} as const

/** Equipment as tiles. A tile opens the details of that piece: what it is for, its issues and repair costs. */
export default function EquipmentPage() {
  const query = useEquipmentAndIssues()
  const open = (query.data?.issues ?? []).filter((i) => i.status === 'OPEN' || i.status === 'IN_PROGRESS')
  const openBy = new Map<string, number>()
  for (const i of open) if (i.equipment_id) openBy.set(i.equipment_id, (openBy.get(i.equipment_id) ?? 0) + 1)
  const nameOf = new Map((query.data?.equipment ?? []).map((e) => [e.id, e.name]))

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Equipment</h1>
        <Link to="new" aria-label="Add equipment" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
      </div>

      {query.isPending ? (
        <StatGridSkeleton tiles={4} label="Loading equipment" />
      ) : query.isError ? (
        <p role="alert">Couldn&apos;t load equipment. <button onClick={() => query.refetch()} className="underline">Try again</button></p>
      ) : query.data.equipment.length === 0 ? (
        <p className="text-sm text-muted-foreground">No equipment added yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
          {query.data.equipment.map((e) => {
            const issues = openBy.get(e.id) ?? 0
            const img = equipmentImageUrl(e.image_path)
            return (
              <li key={e.id}>
                <Link to={e.id} className={`tile relative flex h-full flex-col rounded-[var(--radius-lg)] p-4 lg:p-5 ${TILE[e.status]}`}>
                  {img && <img src={img} alt="" loading="lazy" className="mb-3 size-14 rounded-[var(--radius-md)] object-cover lg:size-16" />}
                  <p className="pr-7 text-base font-extrabold leading-snug">{e.name}</p>
                  <p className={`mt-1 text-xs lg:text-sm ${e.status === 'MAINTENANCE' ? 'opacity-75' : 'text-[var(--text-faint)]'}`}>{e.category ?? 'Uncategorised'}</p>
                  {issues > 0 && (
                    <span
                      className={`absolute right-4 top-4 grid size-6 place-items-center rounded-full text-sm font-bold ${e.status === 'MAINTENANCE' ? 'bg-[var(--status-maintenance-fg)] text-[var(--status-maintenance)]' : 'bg-accent text-black'}`}
                      aria-label={`${issues} open ${issues === 1 ? 'issue' : 'issues'}`}
                    >
                      {issues}
                    </span>
                  )}
                  <span className={`mt-auto w-fit rounded-full px-3 py-1 text-xs font-medium ${CHIP[e.status]}`}>
                    {EQUIPMENT_STATUS[e.status]}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}

      {query.data && (
        <>
          <h2 className="mb-3 mt-8 text-xl font-bold">Open issues</h2>
          {open.length === 0 ? (
            <p className="text-sm text-muted-foreground">No open equipment issues.</p>
          ) : (
            <ListCard>
              {open.map((i) => (
                <ListRow key={i.id}>
                  <Link to={i.equipment_id ?? ''} className="block">
                    <RowHead
                      title={i.title}
                      aside={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{i.priority.toLowerCase()}</span>}
                      sub={`${nameOf.get(i.equipment_id ?? '') ?? 'Equipment'} · ${formatAgo(i.created_at)}`}
                    />
                  </Link>
                </ListRow>
              ))}
            </ListCard>
          )}
        </>
      )}
    </>
  )
}
