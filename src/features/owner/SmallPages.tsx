import { useState } from 'react'
import { Plus } from '@phosphor-icons/react'
import { Block, PageHead, type Tone } from '@/components/kit'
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
  return (
    <>
      <PageHead title="Plans" actions={[{ label: 'New plan', Icon: Plus, onClick: () => setAdding(true) }]} />
      <Window open={adding} title="New plan" size="lg" onClose={() => setAdding(false)}><NewPlanForm onClose={() => setAdding(false)} /></Window>
      <Outlet />
      <QueryList query={query} emptyTitle="No plans yet" emptyHint="Tap + to add one.">
        {(rows) => {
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
  const { data, isPending, isError } = useGymSettings()
  return (
    <>
      <PageHead title="Gym settings" />
      {isPending ? (
        <SkeletonCard className="h-40 rounded-[var(--radius-lg)]" />
      ) : isError ? (
        <p role="alert">Couldn't load settings</p>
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
