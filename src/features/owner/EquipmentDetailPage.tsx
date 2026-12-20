import { useState } from 'react'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { CaretLeft } from '@phosphor-icons/react'
import { Link, useNavigate, useParams } from 'react-router'
import { Amount, CompactRow, ListCard, ListRow, RowTag } from '@/components/shared/ListCard'
import { Figure } from '@/components/shared/Figure'
import { FILLED, StatTile, TILE, TILE_LABEL, TONE } from '@/components/shared/StatTile'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { equipmentImageUrl } from '@/features/public/api'
import { photoCredit } from '@/features/public/photo-credits'
import { useReportIssue, useSaveEquipment, useSetIssueStatus } from './api'
import { Field, primaryBtn, TextAreaField, buttonRow } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { EquipmentPreview } from './EquipmentPreview'
import { PreviewLayout } from '@/components/shared/PreviewLayout'
import { EQUIPMENT_STATUS, STATUS_FILL } from './equipment-status'
import { COST_KINDS, useAddCost, useDeleteCost, useEquipmentDetail, useSetRepairCost, useUpdateCost, type CostInput, type CostKind } from './people-api'
import { Select } from '@/components/shared/Select'
import { Spinner } from '@/components/ui/spinner'
import { DateInput } from '@/components/shared/DateInput'
import { btn } from '@/components/shared/styles'

const ISSUE_STATUS = { OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' } as const
type IssueStatus = keyof typeof ISSUE_STATUS
const field = 'h-12 rounded-full border border-[var(--border-strong)] bg-background px-4 text-base'

type Issue = NonNullable<ReturnType<typeof useEquipmentDetail>['data']>['issues'][number]

/** The repair cost of one issue, editable at any time. It comes off revenue. Save shows only once the value changed. */
function CostForm({ issue }: { issue: Issue }) {
  const save = useSetRepairCost()
  const [value, setValue] = useState(issue.repair_cost === null ? '' : String(issue.repair_cost))
  const n = Number(value)
  const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0
  const changed = n !== Number(issue.repair_cost)
  return (
    <form
      className="flex min-w-0 gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ issueId: issue.id, cost: n })
      }}
    >
      <input aria-label="Repair cost in rupees" placeholder="Cost (₹)" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className={`${field} h-12 w-32 tabular-nums`} />
      {valid && changed && (
        <button type="submit" disabled={save.isPending} className={btn('primary', 'lg', 'shrink-0')}>
          {save.isPending ? <><Spinner />Saving…</> : 'Save cost'}
        </button>
      )}
    </form>
  )
}

type Cost = NonNullable<ReturnType<typeof useEquipmentDetail>['data']>['costs'][number]
const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

/** One form for adding or editing a cost: type, amount, date and an optional note. */
function CostForm2({ initial, submitLabel, pending, onSubmit, onCancel }: {
  initial: CostInput; submitLabel: string; pending: boolean; onSubmit: (v: CostInput) => void; onCancel?: () => void
}) {
  const [kind, setKind] = useState<CostKind>(initial.kind)
  const [amount, setAmount] = useState(initial.amount ? String(initial.amount) : '')
  const [date, setDate] = useState(initial.date)
  const [note, setNote] = useState(initial.note)
  const n = Number(amount)
  const valid = amount.trim() !== '' && Number.isFinite(n) && n >= 0 && date !== ''
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSubmit({ kind, amount: n, date, note: note.trim() })
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <Select aria-label="Cost type" value={kind} onChange={(e) => setKind(e.target.value as CostKind)} className={`${field} text-sm`}>
          {Object.entries(COST_KINDS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </Select>
        <input aria-label="Amount in rupees" placeholder="Amount (INR)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${field} tabular-nums`} />
      </div>
      <DateInput aria-label="Date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} className={field} />
      <input aria-label="Note" placeholder="Note (optional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={field} />
      <div className={buttonRow}>
        <button type="submit" disabled={!valid || pending} className={btn('primary', 'lg')}>
          {pending ? <><Spinner />Saving…</> : submitLabel}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className={btn('secondary', 'lg')}>Cancel</button>}
      </div>
    </form>
  )
}

function CostRow({ c }: { c: Cost }) {
  const update = useUpdateCost()
  const del = useDeleteCost()
  const [editing, setEditing] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  if (editing) {
    return (
      <ListRow>
        <OpensHere>
          <CostForm2
            initial={{ kind: c.kind as CostKind, amount: Number(c.amount), date: c.incurred_on, note: c.note ?? '' }}
            submitLabel="Save changes"
            pending={update.isPending}
            onSubmit={(v) => update.mutate({ id: c.id, ...v }, { onSuccess: () => setEditing(false) })}
            onCancel={() => setEditing(false)}
          />
        </OpensHere>
        {update.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn&apos;t save. Try again.</p>}
      </ListRow>
    )
  }
  const kind = COST_KINDS[c.kind as CostKind] ?? c.kind
  return (
    <CompactRow
      title={kind}
      meta={[shortDate(c.incurred_on), c.note].filter(Boolean).join(' · ')}
      value={
        <span className="flex items-center gap-1">
          <Amount value={formatINR(Number(c.amount))} />
          <ConfirmSheet open={askDelete} title={`Delete this ${kind.toLowerCase()} cost?`} body={`${formatINR(Number(c.amount))}. This cannot be undone.`} confirmLabel="Delete cost" danger pending={del.isPending} onConfirm={() => { del.mutate(c.id); setAskDelete(false) }} onClose={() => setAskDelete(false)} />
          <RowMenu label={`Actions for ${kind} cost`}>
            {(close) => (
              <>
                <MenuItem onClick={() => { close(); setEditing(true) }}>Edit</MenuItem>
                <MenuItem danger disabled={del.isPending} onClick={() => { close(); setAskDelete(true) }}>Delete</MenuItem>
              </>
            )}
          </RowMenu>
        </span>
      }
    />
  )
}

function Costs({ equipmentId, costs }: { equipmentId: string; costs: Cost[] }) {
  const add = useAddCost(equipmentId)
  const [adding, setAdding] = useState(false)
  return (
    <section aria-label="Costs" className="flex flex-col gap-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">Costs</h2>
        <AddAction label="Add cost" onClick={() => setAdding(true)} />
      </div>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add cost">
        <CostForm2
          initial={{ kind: 'MAINTENANCE', amount: 0, date: todayStr(), note: '' }}
          submitLabel="Add cost"
          pending={add.isPending}
          onSubmit={(v) => add.mutate(v, { onSuccess: () => setAdding(false) })}
          onCancel={() => setAdding(false)}
        />
        {add.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn&apos;t add the cost. Try again.</p>}
      </Sheet>
      <ListCard empty={costs.length === 0 ? 'No costs entered yet' : undefined}>
        {costs.map((c) => (
          <CostRow key={c.id} c={c} />
        ))}
      </ListCard>
    </section>
  )
}

const PRIORITIES = [['LOW', 'Low'], ['MEDIUM', 'Medium'], ['HIGH', 'High'], ['CRITICAL', 'Critical']] as const

function ReportIssueSheet({ equipmentId, onClose }: { equipmentId: string; onClose: () => void }) {
  const report = useReportIssue()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number][0]>('MEDIUM')
  const [tried, setTried] = useState(false)
  const bad = title.trim().length < 3
  const chip = 'min-h-11 rounded-full border px-4 text-sm font-semibold aria-checked:border-foreground aria-checked:bg-foreground aria-checked:text-background'
  const submit = () => {
    setTried(true)
    if (bad) return
    report.mutate({ equipment_id: equipmentId, title: title.trim(), description: description.trim(), priority }, { onSuccess: onClose })
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title="Report an issue"
      footer={
        <>
          {report.isError && <p role="alert" className="mr-auto self-center text-sm text-[var(--danger)]">Couldn’t save. Try again.</p>}
          <button type="button" onClick={submit} disabled={report.isPending} className={primaryBtn}>{report.isPending ? <><Spinner />Saving…</> : 'Report'}</button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <Field label="What is wrong" maxLength={120} placeholder="e.g. Cable frayed near the pulley" value={title} onChange={(e) => setTitle(e.target.value)} error={tried && bad ? 'Write a short title' : undefined} />
        <TextAreaField label="Details (optional)" maxLength={1000} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        <div className="flex flex-col gap-2">
          <p id="prio-l" className="text-sm text-muted-foreground">Priority</p>
          <div role="radiogroup" aria-labelledby="prio-l" className="flex flex-wrap gap-2">
            {PRIORITIES.map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={priority === v} onClick={() => setPriority(v)} className={chip}>{l}</button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  )
}

export default function EquipmentDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const query = useEquipmentDetail(id)
  const setStatus = useSetIssueStatus()
  const save = useSaveEquipment(id)
  const [reporting, setReporting] = useState(false)
  const [askRetire, setAskRetire] = useState(false)

  if (query.isPending) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" />
  if (query.isError || !query.data.equipment) return <p role="alert">Couldn&apos;t load this equipment. <button onClick={() => query.refetch()} className="inline-flex min-h-11 items-center underline">Try again</button></p>

  const { equipment: e, issues, costs } = query.data
  const img = equipmentImageUrl(e.image_path)
  const spent = issues.reduce((s, i) => s + Number(i.repair_cost ?? 0), 0) + costs.reduce((s, c) => s + Number(c.amount), 0)

  const credit = photoCredit(e.image_path)
  const openIssues = issues.filter((i) => i.status === 'OPEN' || i.status === 'IN_PROGRESS').length
  const retire = () =>
    save.mutate(
      { name: e.name, category: e.category, brand: e.brand, model: e.model, public_description: e.public_description, status: 'RETIRED', is_public: e.is_public, image_path: e.image_path },
      { onSuccess: () => setAskRetire(false) },
    )

  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link to="/owner/equipment" className="-ml-3 inline-flex min-h-12 items-center gap-1 rounded-full pl-3 pr-4 text-base font-semibold text-muted-foreground hover:text-foreground">
          <CaretLeft size={20} weight="bold" aria-hidden="true" />Equipment
        </Link>
        <RowMenu label={`Actions for ${e.name}`}>
          {(close) => (
            <>
              <MenuItem onClick={() => { close(); navigate('edit') }}>Edit</MenuItem>
              {e.status !== 'RETIRED' && <MenuItem danger onClick={() => { close(); setAskRetire(true) }}>Retire equipment</MenuItem>}
            </>
          )}
        </RowMenu>
      </div>
      <ConfirmSheet
        open={askRetire}
        title={`Retire ${e.name}?`}
        body="It moves to Retired. Its issues and costs stay. You can change the status again from Edit."
        confirmLabel="Retire"
        danger
        pending={save.isPending}
        onConfirm={retire}
        onClose={() => setAskRetire(false)}
      />

      <PreviewLayout
        label="About this equipment"
        preview={<EquipmentPreview showTitle={false} image={img} name={e.name} status={e.status} category={e.category} brand={e.brand} model={e.model} description={e.public_description} isPublic={e.is_public} credit={credit} />}
      >
        {/* The hero carries the name, the state and the key figure. The two tiles under it are quieter and never share its colour. */}
        <div className="flex flex-col gap-[var(--tile-gap)]">
          <div className={`${TILE} ${FILLED} text-[var(--occ-fg)] ${STATUS_FILL[e.status]} gap-4`}>
            <span className="w-fit rounded-full bg-white/70 px-3 py-1 text-sm font-semibold text-[var(--occ-fg)]">{EQUIPMENT_STATUS[e.status]}</span>
            <div>
              <h1 className="break-words text-3xl font-black leading-tight lg:text-4xl">{e.name}</h1>
              {(e.category || e.brand) && <p className="mt-1 text-base font-semibold">{[e.category, e.brand].filter(Boolean).join(' · ')}</p>}
            </div>
            <div>
              <p className={TILE_LABEL}>Spent</p>
              <Figure value={formatINR(spent)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
            <StatTile label="Open issues" value={String(openIssues)} className={TONE.refLilac} />
            <StatTile label="Costs logged" value={String(costs.length)} className={TONE.refBlue} />
          </div>
        </div>

        <section aria-label="Issues" className="flex flex-col gap-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold">Issues</h2>
            <AddAction label="Report an issue" text="Report" onClick={() => setReporting(true)} />
          </div>
          <ListCard empty={issues.length === 0 ? 'No issues reported for this equipment' : undefined}>
            {issues.map((i) => (
              <ListRow key={i.id}>
                <div className="flex min-w-0 items-center gap-2">
                  <p className="min-w-0 truncate font-semibold leading-snug">{i.title}</p>
                  <RowTag tone={i.priority === 'HIGH' || i.priority === 'CRITICAL' ? 'warn' : 'neutral'}>{i.priority.toLowerCase()}</RowTag>
                </div>
                <p className="mt-1 truncate text-sm text-[var(--text-faint)]">Reported {shortAgo(i.created_at)}</p>
                {i.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{i.description}</p>}
                {/* Status and repair cost sit side by side, each as wide as it needs (they wrap on a narrow phone). */}
                <div className="mt-3 flex flex-wrap gap-2">
                  <label className="sr-only" htmlFor={`s-${i.id}`}>Issue status</label>
                  <Select
                    id={`s-${i.id}`}
                    value={i.status}
                    disabled={setStatus.isPending}
                    onChange={(ev) => setStatus.mutate({ id: i.id, status: ev.target.value as IssueStatus })}
                    className={`${field} h-12 w-40 text-sm`}
                  >
                    {Object.entries(ISSUE_STATUS).map(([v, l]) => (
                      <option key={v} value={v}>{l}</option>
                    ))}
                  </Select>
                  <CostForm issue={i} />
                </div>
              </ListRow>
            ))}
          </ListCard>
        </section>

        <Costs equipmentId={e.id} costs={costs} />
      </PreviewLayout>
      {reporting && <ReportIssueSheet equipmentId={e.id} onClose={() => setReporting(false)} />}
    </>
  )
}
