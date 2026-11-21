import { Plus } from '@phosphor-icons/react'
import { Link } from 'react-router'
import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatDays, formatINR } from '@/lib/format'
import { useServicePlans } from '@/features/staff/billing-api'

/** Personal training plans and other paid services (diet chart, locker, ...), billed separately from membership plans. */
export default function ServicePlansPage() {
  const query = useServicePlans()
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">PT plans & services</h1>
        <Link to="new" aria-label="New PT plan or service" className="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Plus size={24} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <QueryList query={query} emptyTitle="No PT plans or services yet" emptyHint="Add one with the + button. The desk can then put it on a bill.">
        {(rows) => (
          <ListCard>
            {rows.map((p) => (
              <ListRow key={p.id}>
                <Link to={p.id} className="block">
                  <RowHead
                    title={p.name}
                    aside={<span className="font-dot text-2xl leading-none">{formatINR(Number(p.price))}</span>}
                    sub={`${p.kind === 'PERSONAL_TRAINING' ? 'Personal training' : 'Service'} · ${p.duration_days ? formatDays(p.duration_days) : 'one time'}${p.is_active ? '' : ' · inactive'}`}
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
