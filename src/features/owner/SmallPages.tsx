import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { QueryList } from '@/components/shared/QueryState'
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm'
import { formatDate, formatDays, formatINR } from '@/lib/format'
import { CapacityForm } from './CapacityForm'
import { useAllPlans, useDirectory, useEquipmentAndIssues, useGymSettings, useRegistrations, useSetIssueStatus, useStaff } from './api'

const Back = () => <Link to="/owner/more" className="inline-flex min-h-12 min-w-12 items-center text-sm underline">Back</Link>
const chip = 'shrink-0 rounded-full bg-secondary px-3 py-1 text-xs'
const card = 'rounded-[var(--radius-lg)] border bg-card p-4'

const ISSUE_STATUS = { OPEN: 'Open', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' } as const

/** Changes take effect immediately. The select is labelled for screen readers. */
function IssueStatusSelect({ id, status }: { id: string; status: keyof typeof ISSUE_STATUS }) {
  const setStatus = useSetIssueStatus()
  return (
    <select
      aria-label="Issue status"
      value={status}
      disabled={setStatus.isPending}
      onChange={(e) => setStatus.mutate({ id, status: e.target.value as keyof typeof ISSUE_STATUS })}
      className="h-12 shrink-0 rounded-md border border-[var(--border-strong)] bg-background px-2 text-sm"
    >
      {Object.entries(ISSUE_STATUS).map(([v, l]) => (
        <option key={v} value={v}>{l}</option>
      ))}
    </select>
  )
}

export function TeamPage() {
  const query = useStaff()
  const directory = useDirectory()
  return (
    <>
      <Back />
      <h1 className="mb-4 text-4xl font-black">Team</h1>
      <QueryList query={query} emptyTitle="No staff accounts.">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {rows.map((r) => {
              const p = directory.data?.get(r.user_id)
              return (
                <li key={`${r.user_id}-${r.role}`} className={`${card} flex items-center justify-between gap-3`}>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p?.full_name ?? p?.email ?? 'Staff'}</p>
                    {p?.full_name && <p className="truncate text-xs text-muted-foreground">{p.email}</p>}
                  </div>
                  <span className={chip}>{r.role.charAt(0) + r.role.slice(1).toLowerCase()}{r.status === 'SUSPENDED' ? ' · suspended' : ''}</span>
                </li>
              )
            })}
          </ul>
        )}
      </QueryList>
    </>
  )
}

export function RegistrationsPage() {
  const query = useRegistrations()
  return (
    <>
      <Back />
      <h1 className="mb-4 text-4xl font-black">Registrations</h1>
      <QueryList query={query} emptyTitle="No registration requests." emptyHint="Applications from invitation links will appear here.">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {rows.map((r) => (
              <li key={r.id} className={`${card} flex items-center justify-between gap-3`}>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{r.full_name}</p>
                  <p className="text-xs text-muted-foreground">{r.registration_type === 'TRAINER' ? 'Trainer' : 'Member'} · {formatDate(r.submitted_at)}</p>
                </div>
                <span className={chip}>{r.status === 'PENDING_REVIEW' ? 'To review' : r.status === 'APPROVED' ? 'Approved' : 'Rejected'}</span>
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}

export function EquipmentPage() {
  const query = useEquipmentAndIssues()
  return (
    <>
      <Back />
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Equipment</h1>
        <Link to="new" aria-label="Add equipment" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      {query.isPending ? (
        <div className="h-24 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" />
      ) : query.isError ? (
        <p role="alert">Couldn't load equipment. <button onClick={() => query.refetch()} className="underline">Try again</button></p>
      ) : (
        <>
          <h2 className="mb-3 text-xl font-extrabold">Issues</h2>
          {query.data.issues.length === 0 ? (
            <p className="text-sm text-muted-foreground">No equipment issues reported.</p>
          ) : (
            <ul className="flex flex-col gap-[var(--tile-gap)]">
              {query.data.issues.map((i) => (
                <li key={i.id} className={`${card} flex items-center justify-between gap-3`}>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{i.title}</p>
                    <p className="text-xs text-muted-foreground">{i.priority.toLowerCase()} priority · {formatDate(i.created_at)}</p>
                  </div>
                  <IssueStatusSelect id={i.id} status={i.status} />
                </li>
              ))}
            </ul>
          )}
          <h2 className="mb-3 mt-8 text-xl font-extrabold">Equipment list</h2>
          {query.data.equipment.length === 0 ? (
            <p className="text-sm text-muted-foreground">No equipment added yet.</p>
          ) : (
            <ul className="flex flex-col gap-[var(--tile-gap)]">
              {query.data.equipment.map((e) => (
                <li key={e.id}>
                  <Link to={e.id} className={`${card} flex items-center justify-between gap-3`}>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{e.name}</p>
                      <p className="text-xs text-muted-foreground">{e.category ?? 'Uncategorised'}{e.is_public ? '' : ' · hidden from public'}</p>
                    </div>
                    <span className={chip}>{e.status.toLowerCase()}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  )
}

export function PlansPage() {
  const query = useAllPlans()
  return (
    <>
      <Back />
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Plans</h1>
        <Link to="new" aria-label="New plan" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <QueryList query={query} emptyTitle="No plans yet." emptyHint="Use the plus button to create the first plan.">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {rows.map((p) => (
              <li key={p.id}>
                <Link to={p.id} className={`${card} flex items-center justify-between gap-3`}>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.name}</p>
                    <p className="text-xs text-muted-foreground">{formatDays(p.duration_days)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-heading text-xl font-black">{formatINR(p.price)}</p>
                    {!p.is_active && <span className={chip}>inactive</span>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}

export function SettingsPage() {
  const { data, isPending, isError } = useGymSettings()
  return (
    <>
      <Back />
      <h1 className="mb-4 text-4xl font-black">Gym settings</h1>
      {isPending ? (
        <div className="h-24 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" />
      ) : isError ? (
        <p role="alert">Couldn't load settings.</p>
      ) : !data ? (
        <>
          <div className="rounded-[var(--radius-lg)] border border-dashed p-5">
            <p className="font-semibold">Capacity is not set.</p>
            <p className="mt-1 text-sm text-muted-foreground">Until it is set, members only see a head count, not how busy the gym is.</p>
          </div>
          <CapacityForm current={null} />
        </>
      ) : (
        <>
          <dl className={card}>
            <dt className="text-xs text-muted-foreground">Maximum capacity</dt>
            <dd className="mb-3 font-semibold">{data.max_capacity}</dd>
            <dt className="text-xs text-muted-foreground">Time zone</dt>
            <dd className="mb-3 font-semibold">{data.timezone}</dd>
            <dt className="text-xs text-muted-foreground">Currency</dt>
            <dd className="font-semibold">{data.currency_code}</dd>
          </dl>
          <CapacityForm key={data.max_capacity} current={data.max_capacity} />
        </>
      )}
    </>
  )
}

export function AccountPage() {
  return (
    <>
      <Back />
      <h1 className="mb-4 text-4xl font-black">Account</h1>
      <ChangePasswordForm />
    </>
  )
}
