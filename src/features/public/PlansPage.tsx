import { QueryList } from '@/components/shared/QueryState'
import { formatDays, formatINR } from '@/lib/format'
import { usePlans } from './api'

export default function PlansPage() {
  const query = usePlans()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Plans</h1>
      <QueryList query={query} emptyTitle="Plans are coming soon">
        {(plans) => (
          <ul className="flex flex-col gap-[var(--tile-gap)] pc-list">
            {plans.map((p) => (
              <li key={p.id} className="cv-auto rounded-[var(--radius-lg)] kit-tone-ink kit-card p-4">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="text-lg font-extrabold">{p.name}</h2>
                  <span className="money text-xl font-extrabold tabular-nums">{formatINR(p.price)}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{formatDays(p.duration_days)}</p>
                {p.description && <p className="mt-3 text-sm">{p.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}
