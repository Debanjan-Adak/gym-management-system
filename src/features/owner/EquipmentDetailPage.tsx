import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { CompactRow, ListCard, ListRow, RowTag, StatStrip } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { equipmentImageUrl } from '@/features/public/api'
import { photoCredit } from '@/features/public/photo-credits'
import { useReportIssue, useSetIssueStatus } from './api'
import { Field, primaryBtn, TextAreaField } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { EQUIPMENT_STATUS } from './EquipmentPage'
import { COST_KINDS, useAddCost, useDeleteCost, useEquipmentDetail, useSetRepairCost, useUpdateCost, type CostInput, type CostKind } from './people-api'
import { Select } from '@/components/shared/Select'

const ISSUE_STATUS = { OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' } as const
type IssueStatus = keyof typeof ISSUE_STATUS
const field = 'h-12 rounded-md border border-[var(--border-strong)] bg-background px-3 text-base'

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
      className="flex min-w-0 flex-1 gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ issueId: issue.id, cost: n })
      }}
    >
      <input aria-label="Repair cost in rupees" placeholder="Cost (₹)" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className={`${field} h-12 min-w-0 flex-1 text-sm tabular-nums`} />
      {valid && changed && (
        <button type="submit" disabled={save.isPending} className="h-12 shrink-0 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground disabled:opacity-50">
          {save.isPending ? 'Saving…' : 'Save'}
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
      <input aria-label="Date" type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} className={field} />
      <input aria-label="Note" placeholder="Note (optional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={field} />
      <div className="flex gap-2">
        <button type="submit" disabled={!valid || pending} className="h-12 flex-1 rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground disabled:opacity-50">
          {pending ? 'Saving…' : submitLabel}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className="h-12 rounded-full border px-5 text-sm font-medium">Cancel</button>}
      </div>
    </form>
  )
}

function CostRow({ c }: { c: Cost }) {
  const update = useUpdateCost()
  const del = useDeleteCost()
  const [editing, setEditing] = useState(false)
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
          <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{formatINR(Number(c.amount))}</span>
          <RowMenu label={`Actions for ${kind} cost`}>
            {(close) => (
              <>
                <MenuItem onClick={() => { close(); setEditing(true) }}>Edit</MenuItem>
                <MenuItem danger disabled={del.isPending} onClick={() => { close(); if (window.confirm(`Delete this ${kind.toLowerCase()} cost, ${formatINR(Number(c.amount))}? This cannot be undone.`)) del.mutate(c.id) }}>Delete</MenuItem>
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
    <div className="mt-6 flex flex-col gap-3">
      {adding && (
        <OpensHere>
          <div className="rounded-[var(--radius-lg)] border bg-card p-4">
            <CostForm2
              initial={{ kind: 'MAINTENANCE', amount: 0, date: todayStr(), note: '' }}
              submitLabel="Add cost"
              pending={add.isPending}
              onSubmit={(v) => add.mutate(v, { onSuccess: () => setAdding(false) })}
              onCancel={() => setAdding(false)}
            />
            {add.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn&apos;t add the cost. Try again.</p>}
          </div>
        </OpensHere>
      )}
      <ListCard
        title="Costs"
        subtitle="Every cost comes off revenue"
        actions={!adding && <AddAction label="Add cost" onClick={() => setAdding(true)} />}
        empty={costs.length === 0 ? 'No costs entered yet' : undefined}
      >
        {costs.map((c) => (
          <CostRow key={c.id} c={c} />
        ))}
      </ListCard>
    </div>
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
          <button type="button" onClick={submit} disabled={report.isPending} className={primaryBtn}>{report.isPending ? 'Saving…' : 'Report'}</button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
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
  const query = useEquipmentDetail(id)
  const setStatus = useSetIssueStatus()
  const [reporting, setReporting] = useState(false)

  if (query.isPending) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" />
  if (query.isError || !query.data.equipment) return <p role="alert">Couldn&apos;t load this equipment. <button onClick={() => query.refetch()} className="underline">Try again</button></p>

  const { equipment: e, issues, costs } = query.data
  const img = equipmentImageUrl(e.image_path)
  const spent = issues.reduce((s, i) => s + Number(i.repair_cost ?? 0), 0) + costs.reduce((s, c) => s + Number(c.amount), 0)

  return (
    <>
      <div className="mb-1 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {img && <img src={img} alt="" className="size-16 shrink-0 rounded-[var(--radius-md)] object-cover lg:size-20" />}
          <h1 className="text-4xl font-black">{e.name}</h1>
        </div>
        <Link to="edit" className="mt-2 inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Edit</Link>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">{[e.category, e.brand, e.model, EQUIPMENT_STATUS[e.status], e.is_public ? 'on public site' : 'hidden from public site'].filter(Boolean).join(' · ')}</p>
      {photoCredit(e.image_path) && (
        <a href={photoCredit(e.image_path)!.page} target="_blank" rel="noreferrer" className="-mt-3 mb-4 block text-xs text-muted-foreground underline-offset-2 hover:underline">{photoCredit(e.image_path)!.text}</a>
      )}

      <StatStrip items={[
        { label: 'Spent', value: formatINR(spent) },
        { label: 'Open issues', value: issues.filter((i) => i.status === 'OPEN' || i.status === 'IN_PROGRESS').length },
      ]} />

      <section className="tile-hero mb-6 flex flex-col rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg lg:p-7">
        <h2 className="text-lg font-extrabold">What it is for</h2>
        <p className="mt-3 text-base leading-relaxed lg:text-lg">{e.public_description ?? 'No description yet. Add one from Edit.'}</p>
      </section>

      <ListCard title="Issues" actions={<AddAction label="Report an issue" text="Report" onClick={() => setReporting(true)} />} empty={issues.length === 0 ? 'No issues reported for this equipment' : undefined}>
        {issues.map((i) => (
          <ListRow key={i.id}>
            <div className="flex min-w-0 items-center gap-2">
              <p className="min-w-0 truncate font-semibold leading-snug">{i.title}</p>
              <RowTag tone={i.priority === 'HIGH' || i.priority === 'CRITICAL' ? 'warn' : 'neutral'}>{i.priority.toLowerCase()}</RowTag>
            </div>
            <p className="mt-0.5 truncate text-xs text-[var(--text-faint)]">Reported {shortAgo(i.created_at)}</p>
            {i.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{i.description}</p>}
            <div className="mt-3 flex gap-2">
              <label className="sr-only" htmlFor={`s-${i.id}`}>Issue status</label>
              <Select
                id={`s-${i.id}`}
                value={i.status}
                disabled={setStatus.isPending}
                onChange={(ev) => setStatus.mutate({ id: i.id, status: ev.target.value as IssueStatus })}
                className={`${field} h-12 min-w-0 flex-1 text-sm`}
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

      <Costs equipmentId={e.id} costs={costs} />
      {reporting && <ReportIssueSheet equipmentId={e.id} onClose={() => setReporting(false)} />}
    </>
  )
}
