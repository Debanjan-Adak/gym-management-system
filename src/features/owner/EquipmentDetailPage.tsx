import { useState } from 'react'
import { PencilSimple, Plus } from '@phosphor-icons/react'
import { useParams, useSearchParams } from 'react-router'
import { Block, PageHead, Row, RowGroup } from '@/components/kit'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { equipmentImageUrl } from '@/features/public/api'
import { photoCredit } from '@/features/public/photo-credits'
import { useReportIssue, useSetIssueStatus } from './api'
import { Field, primaryBtn, SelectField, TextAreaField, buttonRow } from '@/components/shared/Field'
import { Sheet } from '@/components/shared/Sheet'
import { EquipmentPreview } from './EquipmentPreview'
import { PreviewLayout } from '@/components/shared/PreviewLayout'
import { EquipmentForm } from './EquipmentEditPage'
import { EQUIPMENT_STATUS, priorityPill, STATUS_TONE } from './equipment-status'
import { COST_KINDS, useAddCost, useDeleteCost, useEquipmentDetail, useSetRepairCost, useUpdateCost, type CostInput, type CostKind } from './people-api'
import { Spinner } from '@/components/ui/spinner'
import { btn, tagCls } from '@/components/shared/styles'

const ISSUE_STATUS = { OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' } as const
type IssueStatus = keyof typeof ISSUE_STATUS
const ISSUE_TONE = { OPEN: 'warn', IN_PROGRESS: 'info', RESOLVED: 'good', CLOSED: 'neutral' } as const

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
      className="flex min-w-0 flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ issueId: issue.id, cost: n })
      }}
    >
      <Field label="Repair cost (₹)" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
      {valid && changed && (
        <button type="submit" disabled={save.isPending} className={btn('primary', 'lg')}>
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
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onSubmit({ kind, amount: n, date, note: note.trim() })
      }}
    >
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
        <SelectField label="Type" value={kind} onChange={(e) => setKind(e.target.value as CostKind)}>
          {Object.entries(COST_KINDS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </SelectField>
        <Field label="Amount (₹)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </div>
      <Field label="Date" type="date" value={date} max={todayStr()} onChange={(e) => setDate(e.target.value)} />
      <Field label="Note (optional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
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
  const kind = COST_KINDS[c.kind as CostKind] ?? c.kind
  return (
    <>
      <Row
        title={`${kind} · ${formatINR(Number(c.amount))}`}
        line={[shortDate(c.incurred_on), c.note].filter(Boolean).join(' · ')}
        menu={
          <RowMenu label={`Actions for ${kind} cost`}>
            {(close) => (
              <>
                <MenuItem onClick={() => { close(); setEditing(true) }}>Edit</MenuItem>
                <MenuItem danger disabled={del.isPending} onClick={() => { close(); setAskDelete(true) }}>Delete</MenuItem>
              </>
            )}
          </RowMenu>
        }
      />
      <ConfirmSheet open={askDelete} title={`Delete this ${kind.toLowerCase()} cost?`} body={`${formatINR(Number(c.amount))}. This cannot be undone.`} confirmLabel="Delete cost" danger pending={del.isPending} onConfirm={() => { del.mutate(c.id); setAskDelete(false) }} onClose={() => setAskDelete(false)} />
      <Sheet open={editing} onClose={() => setEditing(false)} title="Edit cost">
        {editing && (
          <CostForm2
            initial={{ kind: c.kind as CostKind, amount: Number(c.amount), date: c.incurred_on, note: c.note ?? '' }}
            submitLabel="Save changes"
            pending={update.isPending}
            onSubmit={(v) => update.mutate({ id: c.id, ...v }, { onSuccess: () => setEditing(false) })}
            onCancel={() => setEditing(false)}
          />
        )}
        {update.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn&apos;t save. Try again.</p>}
      </Sheet>
    </>
  )
}

function Costs({ equipmentId, costs }: { equipmentId: string; costs: Cost[] }) {
  const add = useAddCost(equipmentId)
  const [adding, setAdding] = useState(false)
  return (
    <>
      <RowGroup title="Costs" action={{ label: 'Add cost', Icon: Plus, onClick: () => setAdding(true) }} empty="No costs entered yet">
        {costs.map((c) => (
          <CostRow key={c.id} c={c} />
        ))}
      </RowGroup>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add cost">
        {adding && (
          <CostForm2
            initial={{ kind: 'MAINTENANCE', amount: 0, date: todayStr(), note: '' }}
            submitLabel="Add cost"
            pending={add.isPending}
            onSubmit={(v) => add.mutate(v, { onSuccess: () => setAdding(false) })}
            onCancel={() => setAdding(false)}
          />
        )}
        {add.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn&apos;t add the cost. Try again.</p>}
      </Sheet>
    </>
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

/** One issue: what was reported, its status and what the repair cost. */
function IssueRow({ issue }: { issue: Issue }) {
  const setStatus = useSetIssueStatus()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Row
        title={issue.title}
        line={[priorityPill(issue.priority).label, shortAgo(issue.created_at), issue.repair_cost === null ? null : formatINR(Number(issue.repair_cost))].filter(Boolean).join(' · ')}
        status={{ label: ISSUE_STATUS[issue.status as IssueStatus], tone: ISSUE_TONE[issue.status as IssueStatus] }}
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title={issue.title}>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <p className="flex flex-wrap items-center gap-2 text-base text-muted-foreground"><span className={tagCls(priorityPill(issue.priority).tone)}>{priorityPill(issue.priority).label}</span>Reported {shortAgo(issue.created_at)}</p>
            {issue.description && <p className="text-base">{issue.description}</p>}
          </div>
          <SelectField label="Status" value={issue.status} disabled={setStatus.isPending} onChange={(e) => setStatus.mutate({ id: issue.id, status: e.target.value as IssueStatus })}>
            {Object.entries(ISSUE_STATUS).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </SelectField>
          {setStatus.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn’t change the status. Try again.</p>}
          <CostForm issue={issue} />
        </div>
      </Sheet>
    </>
  )
}

export default function EquipmentDetailPage() {
  const { id } = useParams()
  const query = useEquipmentDetail(id)
  const [reporting, setReporting] = useState(false)
  const [params, setParams] = useSearchParams()
  const closeEdit = () => setParams({}, { replace: true })

  if (query.isPending) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" />
  if (query.isError || !query.data.equipment) return <p role="alert" className="flex flex-wrap items-center gap-3 text-base">Couldn&apos;t load this equipment. <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'md')}>Try again</button></p>

  const { equipment: e, issues, costs } = query.data
  const img = equipmentImageUrl(e.image_path)
  const spent = issues.reduce((s, i) => s + Number(i.repair_cost ?? 0), 0) + costs.reduce((s, c) => s + Number(c.amount), 0)

  const credit = photoCredit(e.image_path)
  const openIssues = issues.filter((i) => i.status === 'OPEN' || i.status === 'IN_PROGRESS').length
  const spentText = formatINR(spent)

  return (
    <>
      <PageHead title={e.name} actions={[{ label: 'Edit equipment', Icon: PencilSimple, to: '?edit=1' }]} />
      <p className="mb-4 flex flex-wrap items-center gap-2 text-base text-muted-foreground">
        <span className={tagCls(STATUS_TONE[e.status])}>{EQUIPMENT_STATUS[e.status]}</span>
        {[e.category, e.brand].filter(Boolean).join(' · ')}
      </p>

      <PreviewLayout
        label="About this equipment"
        preview={<EquipmentPreview showTitle={false} image={img} name={e.name} status={e.status} category={e.category} brand={e.brand} model={e.model} description={e.public_description} isPublic={e.is_public} credit={credit} />}
      >
        <div className="grid grid-cols-2 gap-2">
          <Block tone="orange" label="Spent" figure={spentText} fit={spentText} />
          <Block tone="lilac" label="Open issues" figure={String(openIssues)} fit={spentText} />
        </div>
        <RowGroup title="Issues" count={issues.length} action={{ label: 'Report an issue', Icon: Plus, onClick: () => setReporting(true) }} empty="No issues reported">
          {issues.map((i) => <IssueRow key={i.id} issue={i} />)}
        </RowGroup>
        <Costs equipmentId={e.id} costs={costs} />
      </PreviewLayout>
      {reporting && <ReportIssueSheet equipmentId={e.id} onClose={() => setReporting(false)} />}
      <Sheet open={params.get('edit') === '1'} onClose={closeEdit} title="Edit equipment" size="lg">
        <EquipmentForm
          id={e.id}
          initial={{ name: e.name, category: e.category ?? '', brand: e.brand ?? '', model: e.model ?? '', public_description: e.public_description ?? '', status: e.status, is_public: e.is_public }}
          imagePath={e.image_path ?? null}
          onDone={closeEdit}
        />
      </Sheet>
    </>
  )
}
