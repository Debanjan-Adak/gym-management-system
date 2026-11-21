import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatAgo, formatDate, formatINR } from '@/lib/format'
import { equipmentImageUrl } from '@/features/public/api'
import { useSetIssueStatus } from './api'
import { EQUIPMENT_STATUS } from './EquipmentPage'
import { COST_KINDS, useAddCost, useDeleteCost, useEquipmentDetail, useSetRepairCost, useUpdateCost, type CostInput, type CostKind } from './people-api'
import { Select } from '@/components/shared/Select'

const ISSUE_STATUS = { OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' } as const
type IssueStatus = keyof typeof ISSUE_STATUS
const field = 'h-12 rounded-md border border-[var(--border-strong)] bg-background px-3 text-base'

type Issue = NonNullable<ReturnType<typeof useEquipmentDetail>['data']>['issues'][number]

/** The repair cost of one issue, editable at any time. It comes off revenue. */
function CostForm({ issue }: { issue: Issue }) {
  const save = useSetRepairCost()
  const [value, setValue] = useState(issue.repair_cost === null ? '' : String(issue.repair_cost))
  const n = Number(value)
  const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0
  return (
    <form
      className="mt-3 flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ issueId: issue.id, cost: n })
      }}
    >
      <div className="flex-1">
        <label htmlFor={`c-${issue.id}`} className="mb-1 block text-sm text-muted-foreground">Repair cost (INR)</label>
        <input id={`c-${issue.id}`} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className={`${field} w-full font-dot text-lg`} />
      </div>
      <button type="submit" disabled={!valid || save.isPending || n === Number(issue.repair_cost)} className="h-12 rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground disabled:opacity-50">
        {save.isPending ? 'Saving…' : 'Save'}
      </button>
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
        <input aria-label="Amount in rupees" placeholder="Amount (INR)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${field} font-dot text-lg`} />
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
  const [confirming, setConfirming] = useState(false)
  if (editing) {
    return (
      <ListRow>
        <CostForm2
          initial={{ kind: c.kind as CostKind, amount: Number(c.amount), date: c.incurred_on, note: c.note ?? '' }}
          submitLabel="Save changes"
          pending={update.isPending}
          onSubmit={(v) => update.mutate({ id: c.id, ...v }, { onSuccess: () => setEditing(false) })}
          onCancel={() => setEditing(false)}
        />
        {update.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn&apos;t save. Try again.</p>}
      </ListRow>
    )
  }
  return (
    <ListRow>
      <RowHead
        title={COST_KINDS[c.kind as CostKind] ?? c.kind}
        aside={<span className="font-dot text-2xl leading-none">{formatINR(Number(c.amount))}</span>}
        sub={`${formatDate(`${c.incurred_on}T00:00:00+05:30`)}${c.note ? ` · ${c.note}` : ''}`}
      />
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => setEditing(true)} className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Edit</button>
        {confirming ? (
          <button type="button" disabled={del.isPending} onClick={() => del.mutate(c.id)} className="h-10 rounded-full bg-[var(--danger)] px-4 text-sm font-semibold text-black">Delete for good?</button>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Delete</button>
        )}
      </div>
    </ListRow>
  )
}

function Costs({ equipmentId, costs }: { equipmentId: string; costs: Cost[] }) {
  const add = useAddCost(equipmentId)
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="mb-3 mt-8 flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Costs</h2>
        {!adding && <button type="button" onClick={() => setAdding(true)} className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Add cost</button>}
      </div>
      <p className="mb-3 text-sm text-muted-foreground">Maintenance, servicing, parts and other spending on this equipment. Every cost comes off revenue.</p>
      {adding && (
        <div className="mb-3 rounded-[var(--radius-lg)] border bg-card p-4">
          <CostForm2
            initial={{ kind: 'MAINTENANCE', amount: 0, date: todayStr(), note: '' }}
            submitLabel="Add cost"
            pending={add.isPending}
            onSubmit={(v) => add.mutate(v, { onSuccess: () => setAdding(false) })}
            onCancel={() => setAdding(false)}
          />
          {add.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn&apos;t add the cost. Try again.</p>}
        </div>
      )}
      {costs.length === 0 ? (
        !adding && <p className="text-sm text-muted-foreground">No costs entered yet.</p>
      ) : (
        <ListCard>
          {costs.map((c) => (
            <CostRow key={c.id} c={c} />
          ))}
        </ListCard>
      )}
    </>
  )
}

export default function EquipmentDetailPage() {
  const { id } = useParams()
  const query = useEquipmentDetail(id)
  const setStatus = useSetIssueStatus()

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
      <p className="mb-4 text-sm text-muted-foreground">{[e.category, e.brand, e.model].filter(Boolean).join(' · ') || 'No category yet'}</p>

      <div className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <section className="tile-hero col-span-2 flex flex-col rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg lg:p-7">
          <h2 className="text-base font-extrabold">What it is for</h2>
          <p className="mt-3 text-base leading-relaxed lg:text-lg">{e.public_description ?? 'No description yet. Add one from Edit.'}</p>
        </section>
        <div className="tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <p className="text-base font-extrabold">Status</p>
          <span className={`mt-auto w-fit rounded-full px-3 py-1 font-dot text-lg ${e.status === 'AVAILABLE' ? 'bg-[var(--success)] text-black' : e.status === 'MAINTENANCE' ? 'bg-[var(--status-maintenance)] text-[var(--status-maintenance-fg)]' : 'bg-secondary'}`}>{EQUIPMENT_STATUS[e.status]}</span>
          <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">{e.is_public ? 'Shown on the public site' : 'Hidden from the public site'}</p>
        </div>
        <div className="tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <p className="text-base font-extrabold">Spent</p>
          <p className={`mt-auto pt-3 font-dot leading-none ${spent > 99999 ? 'text-3xl lg:text-4xl' : 'text-4xl lg:text-5xl'}`}>{formatINR(spent)}</p>
          <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">{costs.length + issues.filter((i) => i.repair_cost !== null).length} entries</p>
        </div>
      </div>

      <h2 className="mb-3 text-xl font-bold">Issues</h2>
      {issues.length === 0 ? (
        <p className="text-sm text-muted-foreground">No issues reported for this equipment.</p>
      ) : (
        <ListCard>
          {issues.map((i) => {
            return (
              <ListRow key={i.id}>
                <RowHead title={i.title} aside={<span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{i.priority.toLowerCase()}</span>} sub={`Reported ${formatAgo(i.created_at)}`} />
                {i.description && <p className="mt-2 rounded-lg bg-secondary p-3 text-sm">{i.description}</p>}
                <div className="mt-3">
                  <label className="sr-only" htmlFor={`s-${i.id}`}>Issue status</label>
                  <Select
                    id={`s-${i.id}`}
                    value={i.status}
                    disabled={setStatus.isPending}
                    onChange={(ev) => setStatus.mutate({ id: i.id, status: ev.target.value as IssueStatus })}
                    className={`${field} h-11 text-sm`}
                  >
                    {Object.entries(ISSUE_STATUS).map(([v, l]) => (
                      <option key={v} value={v}>{l}</option>
                    ))}
                  </Select>
                </div>
                <CostForm issue={i} />
              </ListRow>
            )
          })}
        </ListCard>
      )}

      <Costs equipmentId={e.id} costs={costs} />
    </>
  )
}
