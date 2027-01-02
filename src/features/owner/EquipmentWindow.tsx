import { useState } from 'react'
import { CurrencyInr, PencilSimple, Warning } from '@phosphor-icons/react'
import { useParams, useSearchParams } from 'react-router'
import { Block, Row, RowGroup } from '@/components/kit'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Field, TextAreaField } from '@/components/shared/Field'
import { Choice, formFoot } from '@/components/shared/FormParts'
import { Photo } from '@/components/shared/Photo'
import { Unavailable } from '@/components/shared/Unavailable'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { FormSkeleton } from '@/components/shared/Skeleton'
import { useCloseToList, useUnsaved, Window } from '@/components/shared/Window'
import { changed } from '@/lib/changed'
import { btn, tagCls } from '@/components/shared/styles'
import { toast } from '@/lib/toast'
import { Spinner } from '@/components/ui/spinner'
import { equipmentImageUrl } from '@/features/public/api'
import { photoCredit } from '@/features/public/photo-credits'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { useReportIssue, useSaveEquipment, useSetIssueStatus } from './api'
import { useCostMethods, useSaveCostWithMethod } from './cost-method-api'
import { EquipmentForm } from './EquipmentForm'
import { MethodField, methodName, type Method } from './MethodField'
import { EQUIPMENT_STATUS, priorityPill, type EquipmentStatus } from './equipment-status'
import { COST_KINDS, useDeleteCost, useEquipmentDetail, useSetRepairCost, type CostInput, type CostKind } from './people-api'

const ISSUE_STATUS = { OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' } as const
type IssueStatus = keyof typeof ISSUE_STATUS
const ISSUE_TONE = { OPEN: 'warn', IN_PROGRESS: 'info', RESOLVED: 'good', CLOSED: 'neutral' } as const
const PRIORITIES = [{ value: 'LOW', label: 'Low' }, { value: 'MEDIUM', label: 'Medium' }, { value: 'HIGH', label: 'High' }, { value: 'CRITICAL', label: 'Critical' }] as const

type Detail = NonNullable<ReturnType<typeof useEquipmentDetail>['data']>
type Machine = NonNullable<Detail['equipment']>
type Issue = Detail['issues'][number]
type Cost = Detail['costs'][number]
const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const options = <T extends string>(names: Record<T, string>) => Object.entries(names).map(([value, label]) => ({ value: value as T, label: label as string }))
const error = 'text-base text-[var(--danger)]'

/** What the window shows. Everything about one machine happens here: nothing opens on another page or over this window. */
export type View = { is: 'details' } | { is: 'edit' } | { is: 'report' } | { is: 'issue'; id: string } | { is: 'cost'; id?: string }

/** One machine in a window over whatever was open: its state, what it cost, its issues, and the forms to change them. */
export function EquipmentWindow({ id, start, onClose }: { id: string; /** Opens on this step (a problem, a form) instead of the machine itself; finishing it closes the window. */ start?: View; onClose: () => void }) {
  const query = useEquipmentDetail(id)
  const [view, setView] = useState<View>(start ?? { is: 'details' })
  const back = () => setView({ is: 'details' })
  // Straight from the list to one job: done means back to the list.
  const done = start && view === start ? onClose : back
  const e = query.data?.equipment
  const issue = view.is === 'issue' ? query.data?.issues.find((i) => i.id === view.id) : undefined
  const cost = view.is === 'cost' ? query.data?.costs.find((c) => c.id === view.id) : undefined
  const title = view.is === 'edit' ? 'Edit equipment' : view.is === 'report' ? 'Report a problem' : view.is === 'issue' ? 'Problem' : view.is === 'cost' ? (view.id ? 'Edit cost' : 'Add cost') : (e?.name ?? 'Equipment')
  return (
    <Window open onClose={onClose} onBack={view.is === 'details' ? undefined : back} title={title} size="lg"
      actions={e && view.is === 'details' ? <button type="button" onClick={() => setView({ is: 'edit' })} className={btn('secondary', 'md')}><PencilSimple size={20} weight="fill" aria-hidden="true" /><span className="max-sm:sr-only">Edit</span></button> : undefined}>
      {query.isPending ? <FormSkeleton fields={4} title={false} />
        : query.isLoadingError || !e ? <Unavailable error={query.error} onRetry={() => void query.refetch()} />
        : view.is === 'edit' ? (
          <EquipmentForm id={e.id} imagePath={e.image_path ?? null} onDone={done}
            initial={{ name: e.name, category: e.category ?? '', brand: e.brand ?? '', model: e.model ?? '', public_description: e.public_description ?? '', status: e.status, is_public: e.is_public }} />
        )
        : view.is === 'report' ? <ReportForm equipmentId={e.id} name={e.name} onDone={done} />
        : issue ? <IssueView key={issue.id} issue={issue} name={e.name} onDone={done} />
        : view.is === 'cost' ? <CostView equipmentId={e.id} cost={cost} onDone={done} />
        : <Details e={e} issues={query.data.issues} costs={query.data.costs} open={setView} />}
    </Window>
  )
}

/** /owner/equipment/:id, over the list. */
export default function EquipmentRoute() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const [start] = useState<View | undefined>(() => {
    const issue = params.get('problem')
    if (issue) return { is: 'issue', id: issue }
    const job = params.get('do')
    return job === 'edit' || job === 'report' || job === 'cost' ? { is: job } : undefined
  })
  return <EquipmentWindow key={id} id={id} start={start} onClose={useCloseToList()} />
}

function Details({ e, issues, costs, open }: { e: Machine; issues: Issue[]; costs: Cost[]; open: (v: View) => void }) {
  const save = useSaveEquipment(e.id)
  const methods = useCostMethods(e.id)
  const img = equipmentImageUrl(e.image_path)
  const credit = photoCredit(e.image_path)
  const spent = formatINR(issues.reduce((s, i) => s + Number(i.repair_cost ?? 0), 0) + costs.reduce((s, c) => s + Number(c.amount), 0))
  const openIssues = issues.filter((i) => i.status === 'OPEN' || i.status === 'IN_PROGRESS').length
  const about = [e.category, e.brand, e.model].filter(Boolean).join(', ')
  // The new state shows at once; if saving fails the old one comes back with a message.
  const status = save.isPending ? (save.variables.status as EquipmentStatus) : e.status
  const setStatus = (s: EquipmentStatus) => save.mutate({ name: e.name, category: e.category, brand: e.brand, model: e.model, public_description: e.public_description, is_public: e.is_public, image_path: e.image_path, status: s })
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        {img && <Photo zoom src={img} alt={e.name} className="aspect-[16/9] w-full rounded-[var(--radius-md)] object-cover sm:aspect-square sm:size-32 sm:shrink-0" />}
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-base text-muted-foreground">{[about, e.is_public ? 'On the website' : 'Not on the website'].filter(Boolean).join('. ')}</p>
          <Choice label="State" value={status} options={options(EQUIPMENT_STATUS)} onChange={(s) => { if (s !== status) setStatus(s) }} />
          {save.isError && <p role="alert" className={error}>Couldn’t change the state. Try again.</p>}
          {credit && <a href={credit.page} target="_blank" rel="noreferrer" className="text-sm text-muted-foreground underline-offset-2 hover:underline">{credit.text}</a>}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" onClick={() => open({ is: 'report' })} className={btn('primary', 'cta', 'w-full')}><Warning weight="fill" aria-hidden="true" />Report a problem</button>
        <button type="button" onClick={() => open({ is: 'cost' })} className={btn('secondary', 'cta', 'w-full')}><CurrencyInr weight="bold" aria-hidden="true" />Add a cost</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Block tone="money" label="Spent" figure={spent} fit={spent} />
        <Block tone="lilac" label="Problems" figure={String(openIssues)} fit={spent} />
      </div>
      <RowGroup title="Problems" count={issues.length} empty="No problems reported">
        {issues.map((i) => (
          <Row key={i.id} title={i.title} onClick={() => open({ is: 'issue', id: i.id })}
            line={<>{priorityPill(i.priority).label} · {shortAgo(i.created_at)}{i.repair_cost !== null && <> · <span className="money">{formatINR(Number(i.repair_cost))}</span></>}</>}
            status={{ label: ISSUE_STATUS[i.status as IssueStatus], tone: ISSUE_TONE[i.status as IssueStatus] }} />
        ))}
      </RowGroup>
      <RowGroup title="Costs" count={costs.length} empty="No costs entered yet">
        {costs.map((c) => <CostRow key={c.id} c={c} method={methods.data?.get(c.id)} onEdit={() => open({ is: 'cost', id: c.id })} />)}
      </RowGroup>
    </div>
  )
}

function CostRow({ c, method, onEdit }: { c: Cost; method?: Method | null; onEdit: () => void }) {
  const del = useDeleteCost()
  const [asking, setAsking] = useState(false)
  const kind = COST_KINDS[c.kind as CostKind] ?? c.kind
  return (
    <>
      <Row
        title={kind}
        line={<><span className="money">{formatINR(Number(c.amount))}</span> · {[shortDate(c.incurred_on), method ? methodName(method) : null, c.note].filter(Boolean).join(' · ')}</>}
        menu={
          <RowMenu label={`Actions for ${kind} cost`}>
            {(close) => (
              <>
                <MenuItem onClick={() => { close(); onEdit() }}>Edit</MenuItem>
                <MenuItem danger disabled={del.isPending} onClick={() => { close(); setAsking(true) }}>Delete</MenuItem>
              </>
            )}
          </RowMenu>
        }
      />
      <ConfirmSheet open={asking} title={`Delete this ${kind.toLowerCase()} cost?`} body={`${formatINR(Number(c.amount))}. This cannot be undone.`} confirmLabel="Delete cost" danger pending={del.isPending} onConfirm={() => { del.mutate(c.id); setAsking(false) }} onClose={() => setAsking(false)} />
    </>
  )
}

/** Add a cost, or change one. */
function CostView({ equipmentId, cost, onDone }: { equipmentId: string; cost?: Cost; onDone: () => void }) {
  const save = useSaveCostWithMethod(equipmentId)
  const methods = useCostMethods(equipmentId)
  // Untouched, it stays as saved: the database keeps the method when none is sent.
  const [picked, setPicked] = useState<Method | null>(null)
  const method: Method | '' = picked ?? (cost ? methods.data?.get(cost.id) ?? '' : 'CASH')
  const [start] = useState<CostInput>(() => cost ? { kind: cost.kind as CostKind, amount: Number(cost.amount), date: cost.incurred_on, note: cost.note ?? '' } : { kind: 'MAINTENANCE', amount: 0, date: todayStr(), note: '' })
  const [kind, setKind] = useState<CostKind>(start.kind)
  const [amount, setAmount] = useState(cost ? String(start.amount) : '')
  const [date, setDate] = useState(start.date)
  const [note, setNote] = useState(start.note)
  // A new cost with nothing typed yet has nothing to lose.
  useUnsaved(cost ? picked !== null || changed(start, { kind, amount, date, note }) : !!amount.trim() || !!note.trim())
  const n = Number(amount)
  const valid = amount.trim() !== '' && Number.isFinite(n) && n >= 0 && date !== ''
  return (
    <form className="flex flex-col gap-6" onSubmit={(ev) => {
      ev.preventDefault()
      if (!valid) return
      const v = { kind, amount: n, date, note: note.trim() }
      save.mutate({ id: cost?.id, ...v, method: method || undefined }, { onSuccess: () => { toast({ tone: 'done', title: 'Cost saved' }); onDone() } })
    }}>
      <Field label="Amount (₹)" inputMode="decimal" value={amount} onChange={(ev) => setAmount(ev.target.value)} error={amount.trim() && !(Number.isFinite(n) && n >= 0) ? 'Enter an amount' : undefined} />
      <Choice label="What it was for" value={kind} options={options(COST_KINDS)} onChange={setKind} />
      <Field label="Date" type="date" value={date} max={todayStr()} onChange={(ev) => setDate(ev.target.value)} />
      <MethodField value={method} onChange={setPicked} />
      <Field label="Note (optional)" maxLength={300} value={note} onChange={(ev) => setNote(ev.target.value)} />
      <div className={formFoot}>
        {save.isError && <p role="alert" className={error}>Couldn’t save the cost. Try again.</p>}
        <button type="submit" disabled={!valid || save.isPending} className={btn('primary', 'cta', 'w-full')}>{save.isPending ? <><Spinner />Saving…</> : cost ? 'Save changes' : 'Add cost'}</button>
      </div>
    </form>
  )
}

function ReportForm({ equipmentId, name, onDone }: { equipmentId: string; name: string; onDone: () => void }) {
  const report = useReportIssue()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]['value']>('MEDIUM')
  const [tried, setTried] = useState(false)
  const bad = title.trim().length < 3
  useUnsaved(!!title.trim() || !!description.trim())
  return (
    <form className="flex flex-col gap-6" noValidate onSubmit={(ev) => {
      ev.preventDefault()
      setTried(true)
      if (!bad) report.mutate({ equipment_id: equipmentId, title: title.trim(), description: description.trim(), priority }, { onSuccess: () => { toast({ tone: 'done', title: 'Problem reported' }); onDone() } })
    }}>
      <p className="text-base text-muted-foreground">{name}</p>
      <Field label="What is wrong" maxLength={120} placeholder="Cable frayed near the pulley" value={title} onChange={(ev) => setTitle(ev.target.value)} error={tried && bad ? 'Write a few words' : undefined} />
      <Choice label="How urgent" value={priority} options={[...PRIORITIES]} onChange={setPriority} />
      <TextAreaField label="Details (optional)" maxLength={1000} rows={3} value={description} onChange={(ev) => setDescription(ev.target.value)} />
      <div className={formFoot}>
        {report.isError && <p role="alert" className={error}>Couldn’t save. Try again.</p>}
        <button type="submit" disabled={report.isPending} className={btn('primary', 'cta', 'w-full')}>{report.isPending ? <><Spinner />Saving…</> : 'Report problem'}</button>
      </div>
    </form>
  )
}

/** One issue: what was reported, where it stands and what the repair cost. One Save for both; the cost comes off revenue. */
function IssueView({ issue, name, onDone }: { issue: Issue; name: string; onDone: () => void }) {
  const setStatus = useSetIssueStatus()
  const setCost = useSetRepairCost()
  const [{ was, stood }] = useState({ was: issue.repair_cost === null ? '' : String(issue.repair_cost), stood: issue.status as IssueStatus })
  const [status, pick] = useState(stood)
  const [cost, type] = useState(was)
  const n = Number(cost)
  const costChanged = cost.trim() !== was
  const valid = !costChanged || (cost.trim() !== '' && Number.isFinite(n) && n >= 0)
  const dirty = status !== stood || costChanged
  useUnsaved(dirty)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const pill = priorityPill(issue.priority)
  const save = async () => {
    setBusy(true)
    setFailed(false)
    try {
      if (costChanged) await setCost.mutateAsync({ issueId: issue.id, cost: n })
      if (status !== stood) await setStatus.mutateAsync({ id: issue.id, status })
      toast({ tone: 'done', title: 'Saved' })
      onDone()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="flex flex-col gap-6" onSubmit={(ev) => { ev.preventDefault(); if (dirty && valid) void save() }}>
      <div className="flex flex-col gap-2">
        <h3 className="break-words text-xl font-black">{issue.title}</h3>
        <p className="flex flex-wrap items-center gap-2 text-base text-muted-foreground"><span className={tagCls(pill.tone)}>{pill.label}</span>{name}, reported {shortAgo(issue.created_at)}</p>
        {issue.description && <p className="text-base">{issue.description}</p>}
      </div>
      <Choice label="Where it stands" value={status} options={options(ISSUE_STATUS)} onChange={pick} />
      <Field label="Repair cost (₹)" inputMode="decimal" value={cost} onChange={(ev) => type(ev.target.value)} error={valid ? undefined : 'Enter an amount'} />
      <div className={formFoot}>
        {failed && <p role="alert" className={error}>Couldn’t save. Try again.</p>}
        <button type="submit" disabled={!dirty || !valid || busy} className={btn('primary', 'cta', 'w-full')}>{busy ? <><Spinner />Saving…</> : 'Save changes'}</button>
      </div>
    </form>
  )
}
