import { Unavailable } from '@/components/shared/Unavailable'
import { useState } from 'react'
import { Plus } from '@phosphor-icons/react'
import { Block, PageHead, Row, RowGroup, type Tone } from '@/components/kit'
import { useWide } from '@/lib/useWide'
import { PLAN_ICON } from '@/components/shared/PlanKindIcon'
import { Window } from '@/components/shared/Window'
import { Outlet } from 'react-router'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { QueryList } from '@/components/shared/QueryState'
import { useAuth } from '@/features/auth/AuthProvider'
import { AccountSettings } from '@/features/auth/AccountSettings'
import { formatDays, formatINR } from '@/lib/format'
import { CapacityForm } from './CapacityForm'
import { useAllPlans, useGymSettings } from './api'
import { NewPlanForm } from './PlanEditPage'

/** One group of related settings. */
const box = 'kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4 lg:max-w-xl'

/** A plan's colour says what it covers; a plan that is off sale is ink. */
const PLAN_TONES: Record<string, Tone> = { GYM: 'orange', YOGA: 'lilac', GYM_YOGA: 'pink' }

export function PlansPage() {
  const query = useAllPlans()
  const [adding, setAdding] = useState(false)
  const wide = useWide()
  return (
    <>
      <PageHead title="Plans" actions={[{ label: 'New plan', Icon: Plus, onClick: () => setAdding(true) }]} />
      <Window open={adding} title="New plan" size="lg" onClose={() => setAdding(false)}><NewPlanForm onClose={() => setAdding(false)} /></Window>
      <Outlet />
      <QueryList query={query} emptyTitle="No plans yet" emptyHint="Tap + to add one.">
        {(rows) => {
          // A phone gets a list, on sale first: the kind's icon in its colour, the name, how long, the price.
          if (!wide) {
            const list = (title: string, some: typeof rows) => some.length > 0 && (
              <RowGroup title={title} count={some.length}>
                {some.map((p) => {
                  const Icon = PLAN_ICON[p.kind]
                  return <Row key={p.id} to={`/owner/plans/${p.id}`} title={p.name} line={formatDays(p.duration_days)}
                    avatar={<span className="flex w-12 shrink-0 justify-center" style={{ color: `var(--ref-${PLAN_TONES[p.kind] ?? 'orange'})` }}>{Icon && <Icon size={p.kind === 'GYM_YOGA' ? 24 : 28} weight="fill" aria-hidden="true" />}</span>}
                    menu={<span className="money shrink-0 pr-2 text-base font-extrabold tabular-nums">{formatINR(p.price)}</span>} />
                })}
              </RowGroup>
            )
            return <div className="flex flex-col gap-4">{list('On sale', rows.filter((p) => p.is_active))}{list('Off sale', rows.filter((p) => !p.is_active))}</div>
          }
          const fit = rows.map((p) => formatINR(p.price)).reduce((x, y) => (y.length > x.length ? y : x), '')
          return (
            <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {rows.map((p) => (
                <li key={p.id} className="grid min-w-0">
                  <Block
                    tone={p.is_active ? PLAN_TONES[p.kind] ?? 'orange' : 'ink'}
                    icon={PLAN_ICON[p.kind]}
                    label={p.name}
                    figure={formatINR(p.price)}
                    fit={fit}
                    note={[formatDays(p.duration_days), p.is_active ? null : 'off sale'].filter(Boolean).join(', ')}
                    to={`/owner/plans/${p.id}`}
                  />
                </li>
              ))}
            </ul>
          )
        }}
      </QueryList>
    </>
  )
}

export function SettingsPage() {
  const { data, isPending, isLoadingError: isError, error, refetch } = useGymSettings()
  return (
    <>
      <PageHead title="Gym settings" />
      {isPending ? (
        <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" />
      ) : isError ? (
        <Unavailable error={error} onRetry={() => void refetch()} />
      ) : (
        <section aria-label="Gym" className={box}>
          <CapacityForm key={data?.max_capacity ?? 'none'} current={data?.max_capacity ?? null}>
            {data && (
              <dl className="flex flex-col divide-y divide-foreground/10 text-base">
                <div className="flex min-h-12 items-center justify-between gap-4"><dt className="kit-note">Time zone</dt><dd className="min-w-0 break-words text-right font-bold">{data.timezone}</dd></div>
                <div className="flex min-h-12 items-center justify-between gap-4"><dt className="kit-note">Currency</dt><dd className="font-bold">{data.currency_code}</dd></div>
              </dl>
            )}
          </CapacityForm>
        </section>
      )}
    </>
  )
}

export function AccountPage() {
  const { session } = useAuth()
  return (
    <>
      <PageHead title="Account and password" />
      <section aria-label="Account" className={`flex flex-col gap-8 ${box}`}>
        <dl>
          <dt className="kit-note text-base">Signed in as</dt>
          <dd className="break-all text-base font-bold">{session?.user.email}</dd>
        </dl>
        <AccountSettings />
      </section>
    </>
  )
}
