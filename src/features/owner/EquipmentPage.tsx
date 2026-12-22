import { Barbell, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Outlet, useSearchParams } from 'react-router'
import { Block, PageHead, Row, RowGroup, type Tone } from '@/components/kit'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { Photo } from '@/components/shared/Photo'
import { Window } from '@/components/shared/Window'
import { btn } from '@/components/shared/styles'
import { equipmentImageUrl } from '@/features/public/api'
import { shortAgo } from '@/lib/short'
import { useEquipmentAndIssues } from './api'
import { EquipmentForm, NEW_EQUIPMENT } from './EquipmentForm'
import { EQUIPMENT_STATUS, priorityPill, STATUS_TONE, type EquipmentStatus } from './equipment-status'

type Show = 'all' | EquipmentStatus
// Repairs first, retired last.
const ORDER: Record<EquipmentStatus, number> = { MAINTENANCE: 0, AVAILABLE: 1, RETIRED: 2 }

/** Counts, the open issues, then every machine as a row with its photo. A row opens that machine. */
export default function EquipmentPage() {
  const query = useEquipmentAndIssues()
  const [params, setParams] = useSearchParams()
  const [show, setShow] = useState<Show>('all')
  const adding = params.get('add') === '1'
  const closeAdd = () => setParams({}, { replace: true })

  const items = query.data?.equipment ?? []
  const open = (query.data?.issues ?? []).filter((i) => i.status === 'OPEN' || i.status === 'IN_PROGRESS')
  const openBy = new Map<string, number>()
  for (const i of open) if (i.equipment_id) openBy.set(i.equipment_id, (openBy.get(i.equipment_id) ?? 0) + 1)
  const nameOf = new Map(items.map((e) => [e.id, e.name]))
  const shown = items.filter((e) => show === 'all' || e.status === show).sort((a, b) => ORDER[a.status] - ORDER[b.status])
  const paged = usePaged(shown)

  const count = (s: EquipmentStatus) => (query.data ? String(items.filter((e) => e.status === s).length) : '–')
  const tiles: { tone: Tone; label: string; figure: string; show: Show }[] = [
    { tone: 'orange', label: 'Working', figure: count('AVAILABLE'), show: 'AVAILABLE' },
    { tone: 'lilac', label: 'Repair', figure: count('MAINTENANCE'), show: 'MAINTENANCE' },
    { tone: 'pink', label: 'Retired', figure: count('RETIRED'), show: 'RETIRED' },
    { tone: 'yellow', label: 'Open issues', figure: query.data ? String(open.length) : '–', show: 'all' },
  ]

  return (
    <>
      <PageHead title="Equipment" actions={[{ label: 'Add equipment', Icon: Plus, to: '?add=1' }]} />

      {query.isError ? (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-base">Couldn’t load equipment. <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'md')}>Try again</button></p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {tiles.map((t) => (
              <Block key={t.label} tone={t.tone} label={t.label} figure={t.figure} loading={query.isPending}
                onOpen={() => setShow(show === t.show ? 'all' : t.show)} />
            ))}
          </div>

          {/* Repairs come first: above the machines on a phone, beside them on PC. */}
          <div className={`grid gap-4 lg:items-start [&>*]:min-w-0 ${open.length ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]' : ''}`}>
            {open.length > 0 && (
              <RowGroup title="Open issues" count={open.length} className="lg:col-start-2 lg:row-start-1">
                {open.map((i) => (
                  <Row key={i.id} to={i.equipment_id ?? undefined} title={i.title}
                    line={`${nameOf.get(i.equipment_id ?? '') ?? 'Equipment'} · ${shortAgo(i.created_at)}`} status={priorityPill(i.priority)} />
                ))}
              </RowGroup>
            )}
            <div className="min-w-0 lg:col-start-1 lg:row-start-1">
              <RowGroup
                title={show === 'all' ? 'All equipment' : EQUIPMENT_STATUS[show]}
                count={shown.length}
                loading={query.isPending}
                empty={items.length === 0 ? 'No equipment added yet' : 'Nothing here'}
                className={`[&>ul]:lg:grid [&>ul]:lg:grid-cols-2 ${open.length ? '' : '[&>ul]:xl:grid-cols-3'}`}
              >
                {paged.rows.map((e) => {
                  const img = equipmentImageUrl(e.image_path)
                  const issues = openBy.get(e.id) ?? 0
                  return (
                    <Row key={e.id} to={e.id} title={e.name}
                      line={[e.category ?? 'Uncategorised', issues ? `${issues} ${issues === 1 ? 'issue' : 'issues'}` : null].filter(Boolean).join(' · ')}
                      avatar={img ? <Photo src={img} alt="" loading="lazy" className={`size-12 shrink-0 rounded-[var(--radius-md)] object-cover ${e.status === 'RETIRED' ? 'grayscale' : ''}`} /> : undefined}
                      icon={Barbell}
                      status={{ label: EQUIPMENT_STATUS[e.status], tone: STATUS_TONE[e.status] }} />
                  )
                })}
              </RowGroup>
              <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
            </div>
          </div>
        </>
      )}

      {/* A machine opens in a window over this list (equipment/:id), so the list keeps its place. */}
      <Outlet />
      <Window open={adding} onClose={closeAdd} title="Add equipment" size="lg">
        <EquipmentForm initial={NEW_EQUIPMENT} imagePath={null} onDone={closeAdd} />
      </Window>
    </>
  )
}
