import { QueryList } from '@/components/shared/QueryState'
import { formatDays, formatINR } from '@/lib/format'
import { usePlans } from './api'

export default function PlansPage() {
  const query = usePlans()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Plans</h1>
      <QueryList query={query} emptyTitle="Plans are coming soon." emptyHint="Ask at the front desk for current membership options.">
        {(plans) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {plans.map((p) => (
              <li key={p.id} className="cv-auto rounded-[var(--radius-lg)] border bg-card p-5">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="text-xl font-extrabold">{p.name}</h2>
                  <span className="font-heading text-2xl font-black">{formatINR(p.price)}</span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{formatDays(p.duration_days)}</p>
                {p.description && <p className="mt-3 text-sm">{p.description}</p>}
              </li>
            ))}
          </ul>
        )}
      </QueryList>
      <p className="mt-6 text-sm text-[var(--text-faint)]">Pay at the front desk. Membership starts once reception records your payment.</p>
    </>
  )
}
