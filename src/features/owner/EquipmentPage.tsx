import { Barbell } from '@phosphor-icons/react'
import { useState } from 'react'
import { AddMemberButton } from '@/components/shared/AddMemberButton'
import { Figure } from '@/components/shared/Figure'
import { Amount, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { EmptyAdd } from '@/components/shared/ListToolbar'
import { Sheet } from '@/components/shared/Sheet'
import { StatGridSkeleton } from '@/components/shared/Skeleton'
import { FILLED, StatTile, TILE, TILE_LABEL, TONE } from '@/components/shared/StatTile'
import { shortAgo } from '@/lib/short'
import { equipmentImageUrl } from '@/features/public/api'
import { useEquipmentAndIssues } from './api'
import { EquipmentForm, NEW_EQUIPMENT } from './EquipmentEditPage'
import { EQUIPMENT_STATUS, STATUS_FILL, type EquipmentStatus } from './equipment-status'

export { EQUIPMENT_STATUS }

// What needs the owner comes first, retired last.
const GROUPS: [EquipmentStatus, string][] = [['MAINTENANCE', 'Under repair'], ['AVAILABLE', 'Available'], ['RETIRED', 'Retired']]
const TAG = { AVAILABLE: 'good', MAINTENANCE: 'warn', RETIRED: 'neutral' } as const

/** Equipment: one hero tile with how many machines are usable, two small tiles, then the machines as bars grouped by state.
 *  A bar opens the details of that piece: what it is for, its issues and repair costs. */
export default function EquipmentPage() {
  const query = useEquipmentAndIssues()
  const [adding, setAdding] = useState(false)
  const equipment = query.data?.equipment ?? []
  const open = (query.data?.issues ?? []).filter((i) => i.status === 'OPEN' || i.status === 'IN_PROGRESS')
  const openBy = new Map<string, number>()
  for (const i of open) if (i.equipment_id) openBy.set(i.equipment_id, (openBy.get(i.equipment_id) ?? 0) + 1)
  const nameOf = new Map(equipment.map((e) => [e.id, e.name]))
  const count = (s: EquipmentStatus) => equipment.filter((e) => e.status === s).length

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Equipment</h1>
        <AddMemberButton onClick={() => setAdding(true)} label="Add equipment" />
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add equipment" size="lg">
        <EquipmentForm initial={NEW_EQUIPMENT} imagePath={null} onDone={() => setAdding(false)} />
      </Sheet>

      {query.isPending ? (
        <StatGridSkeleton tiles={4} label="Loading equipment" />
      ) : query.isError ? (
        <p role="alert">Couldn&apos;t load equipment. <button onClick={() => query.refetch()} className="inline-flex min-h-11 items-center underline">Try again</button></p>
      ) : equipment.length === 0 ? (
        <EmptyAdd label="Add equipment" hint="Nothing added yet. Add the first machine." onClick={() => setAdding(true)} />
      ) : (
        <>
          {/* Hero first, then two quieter tiles; no two neighbours share a colour. */}
          <section aria-label="Equipment summary" className="mb-8 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
            <div className={`${TILE} ${FILLED} text-[var(--occ-fg)] bg-[var(--ref-lilac)]! col-span-2`}>
              <p className={TILE_LABEL}>Ready to use</p>
              <Figure value={String(count('AVAILABLE'))} unit={`/ ${equipment.length}`} hero />
            </div>
            <StatTile label="Under repair" value={String(count('MAINTENANCE'))} className={TONE.refOrange} />
            <StatTile label="Open issues" value={String(open.length)} className={TONE.refYellow} />
          </section>

          <div className="flex flex-col gap-8">
            {GROUPS.map(([status, title]) => {
              const rows = equipment.filter((e) => e.status === status)
              if (rows.length === 0) return null
              return (
                <section key={status} aria-label={title} className="flex flex-col gap-3">
                  <h2 className="text-lg font-extrabold">{title}</h2>
                  <ListCard>
                    {rows.map((e) => {
                      const issues = openBy.get(e.id) ?? 0
                      const img = equipmentImageUrl(e.image_path)
                      return (
                        <CompactRow
                          key={e.id}
                          to={e.id}
                          avatar={
                            <span aria-hidden="true" className={`grid size-12 shrink-0 place-items-center overflow-hidden rounded-full text-[var(--occ-fg)] ${STATUS_FILL[e.status]}`}>
                              {img ? <img src={img} alt="" loading="lazy" className={`size-full object-cover ${e.status === 'RETIRED' ? 'grayscale' : ''}`} /> : <Barbell size={24} weight="bold" />}
                            </span>
                          }
                          title={e.name}
                          tag={<RowTag tone={TAG[e.status]}>{EQUIPMENT_STATUS[e.status]}</RowTag>}
                          meta={e.category ?? 'Uncategorised'}
                          value={issues > 0 ? <Amount value={String(issues)} suffix={issues === 1 ? 'issue' : 'issues'} /> : undefined}
                        />
                      )
                    })}
                  </ListCard>
                </section>
              )
            })}

            <section aria-label="Open issues" className="flex flex-col gap-3">
              <h2 className="text-lg font-extrabold">Open issues</h2>
              {open.length === 0 ? (
                <p className="text-base text-muted-foreground">No open equipment issues.</p>
              ) : (
                <ListCard>
                  {open.map((i) => (
                    <CompactRow
                      key={i.id}
                      to={i.equipment_id ?? ''}
                      title={i.title}
                      tag={<RowTag tone={i.priority === 'HIGH' || i.priority === 'CRITICAL' ? 'warn' : 'neutral'}>{i.priority.toLowerCase()}</RowTag>}
                      meta={`${nameOf.get(i.equipment_id ?? '') ?? 'Equipment'} · ${shortAgo(i.created_at)}`}
                    />
                  ))}
                </ListCard>
              )}
            </section>
          </div>
        </>
      )}
    </>
  )
}
