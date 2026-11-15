import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatAgo, formatINR } from '@/lib/format'
import { useSetIssueStatus } from './api'
import { EQUIPMENT_STATUS } from './EquipmentPage'
import { useEquipmentDetail, useSetRepairCost } from './people-api'

const ISSUE_STATUS = { OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' } as const
type IssueStatus = keyof typeof ISSUE_STATUS
const field = 'h-12 rounded-md border border-[var(--border-strong)] bg-background px-3 text-base'

type Issue = NonNullable<ReturnType<typeof useEquipmentDetail>['data']>['issues'][number]

/** The repair cost, entered once an issue is resolved. It is counted against revenue on the Payments screen. */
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

export default function EquipmentDetailPage() {
  const { id } = useParams()
  const query = useEquipmentDetail(id)
  const setStatus = useSetIssueStatus()

  if (query.isPending) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" />
  if (query.isError || !query.data.equipment) return <p role="alert">Couldn&apos;t load this equipment. <button onClick={() => query.refetch()} className="underline">Try again</button></p>

  const { equipment: e, issues } = query.data
  const spent = issues.reduce((s, i) => s + Number(i.repair_cost ?? 0), 0)

  return (
    <>
      <div className="mb-1 flex items-start justify-between gap-3">
        <h1 className="text-4xl font-black">{e.name}</h1>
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
          <span className={`mt-auto w-fit rounded-full px-3 py-1 font-dot text-lg ${e.status === 'AVAILABLE' ? 'bg-[var(--success)] text-black' : 'bg-secondary'}`}>{EQUIPMENT_STATUS[e.status]}</span>
          <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">{e.is_public ? 'Shown on the public site' : 'Hidden from the public site'}</p>
        </div>
        <div className="tile flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <p className="text-base font-extrabold">Repairs</p>
          <p className={`mt-auto pt-3 font-dot leading-none ${spent > 99999 ? 'text-3xl lg:text-4xl' : 'text-4xl lg:text-5xl'}`}>{formatINR(spent)}</p>
          <p className="mt-2 text-xs text-[var(--text-faint)] lg:text-sm">{issues.length} {issues.length === 1 ? 'issue' : 'issues'} so far</p>
        </div>
      </div>

      <h2 className="mb-3 text-xl font-bold">Issues</h2>
      {issues.length === 0 ? (
        <p className="text-sm text-muted-foreground">No issues reported for this equipment.</p>
      ) : (
        <ListCard>
          {issues.map((i) => {
            const done = i.status === 'RESOLVED' || i.status === 'CLOSED'
            return (
              <ListRow key={i.id}>
                <RowHead title={i.title} aside={<span className="rounded-full bg-secondary px-3 py-1 font-dot text-sm">{i.priority.toLowerCase()}</span>} sub={`Reported ${formatAgo(i.created_at)}`} />
                {i.description && <p className="mt-2 rounded-lg bg-secondary p-3 text-sm">{i.description}</p>}
                <div className="mt-3">
                  <label className="sr-only" htmlFor={`s-${i.id}`}>Issue status</label>
                  <select
                    id={`s-${i.id}`}
                    value={i.status}
                    disabled={setStatus.isPending}
                    onChange={(ev) => setStatus.mutate({ id: i.id, status: ev.target.value as IssueStatus })}
                    className={`${field} h-11 text-sm`}
                  >
                    {Object.entries(ISSUE_STATUS).map(([v, l]) => (
                      <option key={v} value={v}>{l}</option>
                    ))}
                  </select>
                </div>
                {done && <CostForm issue={i} />}
              </ListRow>
            )
          })}
        </ListCard>
      )}
    </>
  )
}
