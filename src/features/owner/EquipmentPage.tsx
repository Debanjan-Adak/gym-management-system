import { Barbell, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Outlet, useNavigate, useSearchParams } from 'react-router'
import { Block, PageHead, Row, RowGroup, type Tone } from '@/components/kit'
import { DataToolbar } from '@/components/shared/DataTable'
import { FilterPick } from '@/components/shared/FilterChips'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { Photo } from '@/components/shared/Photo'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Window } from '@/components/shared/Window'
import { btn } from '@/components/shared/styles'
import { equipmentImageUrl } from '@/features/public/api'
import { shortAgo } from '@/lib/short'
import { toast } from '@/lib/toast'
import { useEquipmentAndIssues, useSetEquipmentStatus, useSetIssueStatus } from './api'
import { EquipmentForm, NEW_EQUIPMENT } from './EquipmentForm'
import { EQUIPMENT_STATUS, priorityPill, STATUS_TONE, type EquipmentStatus } from './equipment-status'

type Show = 'all' | 'problems' | EquipmentStatus
// Repairs first, retired last.
const ORDER: Record<EquipmentStatus, number> = { MAINTENANCE: 0, AVAILABLE: 1, RETIRED: 2 }
const STATES = Object.keys(EQUIPMENT_STATUS) as EquipmentStatus[]
const MARK: Record<EquipmentStatus, string> = { AVAILABLE: 'Mark as working', MAINTENANCE: 'Mark as in repair', RETIRED: 'Retire' }

/** What needs fixing first, then every machine. Reporting a problem, marking one fixed and changing a machine's state all happen from the list. */
export default function EquipmentPage() {
  const query = useEquipmentAndIssues()
  const setIssue = useSetIssueStatus()
  const setState = useSetEquipmentStatus()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [show, setShow] = useState<Show>('all')
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('all')
  const adding = params.get('add') === '1'
  const closeAdd = () => setParams({}, { replace: true })

  const items = query.data?.equipment ?? []
  const problems = (query.data?.issues ?? []).filter((i) => i.status === 'OPEN' || i.status === 'IN_PROGRESS')
  const openBy = new Map<string, number>()
  for (const i of problems) if (i.equipment_id) openBy.set(i.equipment_id, (openBy.get(i.equipment_id) ?? 0) + 1)
  const nameOf = new Map(items.map((e) => [e.id, e.name]))
  const categories = [...new Set(items.flatMap((e) => e.category ?? []))].sort()
  const text = q.trim().toLowerCase()
  const shown = items
    .filter((e) => (show === 'all' || (show === 'problems' ? openBy.has(e.id) : e.status === show)) && (category === 'all' || e.category === category) && `${e.name} ${e.category ?? ''}`.toLowerCase().includes(text))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status])
  const paged = usePaged(shown)

  const count = (s: EquipmentStatus) => items.filter((e) => e.status === s).length
  const figure = (n: number) => (query.data ? String(n) : '–')
  const tiles: { tone: Tone; label: string; figure: string; show: Show }[] = [
    { tone: 'orange', label: 'Problems', figure: figure(problems.length), show: 'problems' },
    { tone: 'lilac', label: 'Repair', figure: figure(count('MAINTENANCE')), show: 'MAINTENANCE' },
    { tone: 'yellow', label: 'Working', figure: figure(count('AVAILABLE')), show: 'AVAILABLE' },
    { tone: 'pink', label: 'Retired', figure: figure(count('RETIRED')), show: 'RETIRED' },
  ]

  const failed = () => toast({ tone: 'bad', title: 'Couldn’t save. Try again.' })
  const fixed = (i: (typeof problems)[number]) => setIssue.mutate({ id: i.id, status: 'RESOLVED' }, {
    onSuccess: () => toast({ tone: 'done', title: 'Marked as fixed', body: i.title, action: { label: 'Undo', run: () => setIssue.mutate({ id: i.id, status: i.status }, { onError: failed }) } }),
    onError: failed,
  })
  const mark = (e: (typeof items)[number], status: EquipmentStatus) => setState.mutate({ id: e.id, status }, {
    onSuccess: () => toast({ tone: 'done', title: `${e.name}: ${EQUIPMENT_STATUS[status].toLowerCase()}`, action: { label: 'Undo', run: () => setState.mutate({ id: e.id, status: e.status }, { onError: failed }) } }),
    onError: failed,
  })

  return (
    <>
      <PageHead title="Equipment" actions={[{ label: 'Add equipment', Icon: Plus, onClick: () => setParams({ add: '1' }, { replace: true }) }]} />

      {query.isLoadingError ? (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-base">Couldn’t load equipment. <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'md')}>Try again</button></p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {tiles.map((t) => (
              <Block key={t.label} tone={t.tone} label={t.label} figure={t.figure} loading={query.isPending} onOpen={() => setShow(show === t.show ? 'all' : t.show)} />
            ))}
          </div>

          {/* What needs fixing comes first: above the machines on a phone, beside them on PC. */}
          <div className={`grid gap-6 lg:items-start lg:gap-4 [&>*]:min-w-0 ${problems.length ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]' : ''}`}>
            {problems.length > 0 && (
              <RowGroup title="To fix" count={problems.length} className="lg:col-start-2 lg:row-start-1">
                {problems.map((i) => (
                  <Row key={i.id} to={i.equipment_id ? `${i.equipment_id}?problem=${i.id}` : undefined} title={i.title}
                    line={[nameOf.get(i.equipment_id ?? '') ?? 'Equipment', priorityPill(i.priority).label, shortAgo(i.created_at)].join(' · ')}
                    menu={<button type="button" disabled={setIssue.isPending} onClick={() => fixed(i)} aria-label={`Mark fixed: ${i.title}`} className={btn('primary', 'sm')}>Fixed</button>} />
                ))}
              </RowGroup>
            )}
            <div className="min-w-0 lg:col-start-1 lg:row-start-1">
              <DataToolbar
                search={q} onSearch={setQ} placeholder="Search equipment"
                status={{ value: show === 'problems' ? 'all' : show, onChange: (v) => setShow(v as Show), options: [{ value: 'all', label: 'All' }, ...STATES.map((s) => ({ value: s, label: EQUIPMENT_STATUS[s], count: query.data ? count(s) : undefined }))] }}
                filters={categories.length > 1 && <FilterPick label="Category" usual="all" value={category} onChange={setCategory} options={[{ value: 'all', label: 'All categories' }, ...categories.map((c) => ({ value: c, label: c }))]} />}
              />
              <RowGroup
                title={show === 'all' ? 'All equipment' : show === 'problems' ? 'With a problem' : EQUIPMENT_STATUS[show]}
                count={shown.length}
                loading={query.isPending}
                empty={items.length === 0 ? 'No equipment added yet' : 'Nothing matches'}
                className={`[&>ul]:lg:grid [&>ul]:lg:grid-cols-2 ${problems.length ? '' : '[&>ul]:xl:grid-cols-3'}`}
              >
                {paged.rows.map((e) => {
                  const img = equipmentImageUrl(e.image_path)
                  const n = openBy.get(e.id) ?? 0
                  return (
                    <Row key={e.id} to={e.id} title={e.name} wrap
                      line={n ? `${n} ${n === 1 ? 'problem' : 'problems'}` : (e.category ?? 'No category')}
                      avatar={img ? <Photo src={img} alt="" loading="lazy" className={`size-12 shrink-0 rounded-[var(--radius-md)] object-cover ${e.status === 'RETIRED' ? 'grayscale' : ''}`} /> : undefined}
                      icon={Barbell}
                      status={{ label: EQUIPMENT_STATUS[e.status], tone: STATUS_TONE[e.status] }}
                      menu={
                        <RowMenu label={`Actions for ${e.name}`}>
                          {(close) => (
                            <>
                              <MenuItem onClick={() => { close(); navigate(`${e.id}?do=report`) }}>Report a problem</MenuItem>
                              {STATES.filter((s) => s !== e.status).map((s) => <MenuItem key={s} disabled={setState.isPending} onClick={() => { close(); mark(e, s) }}>{MARK[s]}</MenuItem>)}
                              <MenuItem onClick={() => { close(); navigate(`${e.id}?do=cost`) }}>Add a cost</MenuItem>
                              <MenuItem onClick={() => { close(); navigate(`${e.id}?do=edit`) }}>Edit</MenuItem>
                            </>
                          )}
                        </RowMenu>
                      } />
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
