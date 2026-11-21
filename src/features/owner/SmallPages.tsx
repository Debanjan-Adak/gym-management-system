import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { QueryList } from '@/components/shared/QueryState'
import { ChangePasswordForm } from '@/features/auth/ChangePasswordForm'
import { formatDays, formatINR } from '@/lib/format'
import { CapacityForm } from './CapacityForm'
import { useAllPlans, useDirectory, useGymSettings, useStaff } from './api'

const chip = 'shrink-0 rounded-full bg-secondary px-3 py-1 text-xs font-medium'
const card = 'rounded-[var(--radius-lg)] border bg-card p-4'

export function TeamPage() {
  const query = useStaff()
  const directory = useDirectory()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Team</h1>
      <QueryList query={query} emptyTitle="No staff accounts">
        {(rows) => (
          <ListCard>
            {rows.map((r) => {
              const p = directory.data?.get(r.user_id)
              return (
                <ListRow key={`${r.user_id}-${r.role}`}>
                  <RowHead
                    title={p?.full_name ?? p?.email ?? 'Staff'}
                    aside={<span className={chip}>{r.role.charAt(0) + r.role.slice(1).toLowerCase()}{r.status === 'SUSPENDED' ? ' · suspended' : ''}</span>}
                    sub={p?.full_name ? p.email : undefined}
                  />
                </ListRow>
              )
            })}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}

export function PlansPage() {
  const query = useAllPlans()
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Plans</h1>
        <Link to="new" aria-label="New plan" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <QueryList query={query} emptyTitle="No plans yet">
        {(rows) => (
          <ListCard>
            {rows.map((p) => (
              <ListRow key={p.id}>
                <Link to={p.id} className="block">
                  <RowHead
                    title={p.name}
                    aside={<span className="font-dot text-xl leading-none">{formatINR(p.price)}</span>}
                    sub={`${formatDays(p.duration_days)}${p.is_active ? '' : ' · inactive'}`}
                  />
                </Link>
              </ListRow>
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}

export function SettingsPage() {
  const { data, isPending, isError } = useGymSettings()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Gym settings</h1>
      {isPending ? (
        <SkeletonCard className="h-24 rounded-[var(--radius-lg)]" />
      ) : isError ? (
        <p role="alert">Couldn't load settings</p>
      ) : !data ? (
        <>
          <div className="rounded-[var(--radius-lg)] border border-dashed p-5">
            <p className="font-semibold">Capacity is not set.</p>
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
      <h1 className="mb-4 text-4xl font-black">Account</h1>
      <ChangePasswordForm />
    </>
  )
}
