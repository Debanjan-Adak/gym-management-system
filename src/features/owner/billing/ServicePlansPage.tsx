import { useState } from 'react'
import { AddMemberButton } from '@/components/shared/AddMemberButton'
import { OpensHere } from '@/components/shared/OpensHere'
import { Amount, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatDays, formatINR } from '@/lib/format'
import { useServicePlans } from '@/features/staff/billing-api'
import { NewServicePlanForm } from './ServicePlanEditPage'

/** Personal training plans and other paid services (diet chart, locker, ...), billed separately from membership plans. */
export default function ServicePlansPage() {
  const query = useServicePlans()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">PT plans & services</h1>
        <AddMemberButton onClick={() => setAdding(true)} label="New PT plan or service" />
      </div>
      {adding && <OpensHere title="New PT plan or service" onClose={() => setAdding(false)}><NewServicePlanForm onClose={() => setAdding(false)} /></OpensHere>}
      <QueryList query={query} emptyTitle="No PT plans or services yet" emptyHint="Add one with the + button. The desk can then put it on a bill.">
        {(rows) => (
          <ListCard>
            {rows.map((p) => (
              <CompactRow
                key={p.id}
                to={p.id}
                title={p.name}
                tag={p.is_active ? undefined : <RowTag>Inactive</RowTag>}
                meta={`${p.kind === 'PERSONAL_TRAINING' ? 'Personal training' : 'Service'} · ${p.duration_days ? formatDays(p.duration_days) : 'one time'}`}
                value={<Amount value={formatINR(Number(p.price))} />}
              />
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
