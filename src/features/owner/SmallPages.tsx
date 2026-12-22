import { useState } from 'react'
import { AddMemberButton } from '@/components/shared/AddMemberButton'
import { OpensHere } from '@/components/shared/OpensHere'
import { Amount, Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { PlanKindIcon } from '@/components/shared/PlanKindIcon'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { QueryList } from '@/components/shared/QueryState'
import { StatTile, TILE_LABEL, TONE } from '@/components/shared/StatTile'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings } from '@/features/auth/AccountSettings'
import { formatDays, formatINR } from '@/lib/format'
import { CapacityForm } from './CapacityForm'
import { useAllPlans, useGymSettings } from './api'
import { NewPlanForm } from './PlanEditPage'

const box = 'rounded-[var(--radius-lg)] p-4'

export function PlansPage() {
  const query = useAllPlans()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Plans</h1>
        <AddMemberButton onClick={() => setAdding(true)} label="New plan" />
      </div>
      {adding && <OpensHere title="New plan" onClose={() => setAdding(false)}><NewPlanForm onClose={() => setAdding(false)} /></OpensHere>}
      <QueryList query={query} emptyTitle="No plans yet" emptyHint="Tap + to add your first plan.">
        {(rows) => (
          <ListCard>
            {rows.map((p) => (
              <CompactRow
                key={p.id}
                to={`/owner/plans/${p.id}`}
                avatar={<Avatar><PlanKindIcon kind={p.kind} size={18} /></Avatar>}
                title={p.name}
                tag={p.is_active ? undefined : <RowTag>Inactive</RowTag>}
                meta={[{ GYM: 'Gym', YOGA: 'Yoga', GYM_YOGA: 'Gym + Yoga' }[p.kind] ?? p.kind, formatDays(p.duration_days), p.free_yoga_classes ? `${p.free_yoga_classes} free yoga` : null].filter(Boolean).join(' · ')}
                value={<Amount value={formatINR(p.price)} />}
              />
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
        <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" />
      ) : isError ? (
        <p role="alert">Couldn't load settings</p>
      ) : (
        <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:max-w-3xl">
          {data ? (
            <>
              <StatTile label="Capacity" value={String(data.max_capacity)} note="people at once" className={TONE.refBlue} />
              <section className={`flex flex-col justify-between gap-3 bg-tile-paper text-tile-paper-fg ${box}`}>
                <h2 className={TILE_LABEL}>Region</h2>
                <dl className="flex flex-col gap-2">
                  <div><dt className="text-xs opacity-70">Time zone</dt><dd className="break-words font-extrabold">{data.timezone}</dd></div>
                  <div><dt className="text-xs opacity-70">Currency</dt><dd className="font-extrabold">{data.currency_code}</dd></div>
                </dl>
              </section>
            </>
          ) : (
            <p className="col-span-2 rounded-[var(--radius-lg)] border border-dashed p-4 font-semibold">Capacity is not set.</p>
          )}
          <section className={`col-span-2 border bg-card ${box}`}>
            <h2 className={TILE_LABEL}>Change capacity</h2>
            <CapacityForm key={data?.max_capacity ?? 'none'} current={data?.max_capacity ?? null} />
          </section>
        </div>
      )}
    </>
  )
}

export function AccountPage() {
  const { session } = useAuth()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Account and password</h1>
      <div className="grid gap-[var(--tile-gap)] lg:max-w-3xl lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:items-start">
        <section className={`flex min-h-32 flex-col justify-between gap-3 bg-tile-paper text-tile-paper-fg ${box}`}>
          <h2 className={TILE_LABEL}>Signed in as</h2>
          <p className="break-all font-extrabold">{session?.user.email}</p>
        </section>
        <section className={`border bg-card ${box}`}>
          <AccountSettings />
        </section>
      </div>
    </>
  )
}
