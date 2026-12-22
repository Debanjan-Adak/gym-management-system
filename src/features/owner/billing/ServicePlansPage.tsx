import { useState } from 'react'
import { Plus } from '@phosphor-icons/react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { OpensHere } from '@/components/shared/OpensHere'
import { formatDays, formatINR } from '@/lib/format'
import { useServicePlans } from '@/features/staff/billing-api'
import { NewServicePlanForm } from './ServicePlanEditPage'

/** Personal training plans and other paid services (diet chart, locker, ...), billed separately from membership plans. */
export default function ServicePlansPage() {
  const query = useServicePlans()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <PageHead title="Services" actions={[{ label: 'New PT plan or service', Icon: Plus, onClick: () => setAdding(true) }]} />
      {adding && <OpensHere title="New PT plan or service" onClose={() => setAdding(false)}><NewServicePlanForm onClose={() => setAdding(false)} /></OpensHere>}
      {query.isError ? (
        <p role="alert" className="text-base">Couldn’t load plans. <button onClick={() => query.refetch()} className="min-h-11 underline">Try again</button></p>
      ) : (
        <RowGroup title="Plans" count={query.data?.length} loading={query.isPending} empty="No PT plans yet">
          {query.data?.map((p) => (
            <Row key={p.id} to={p.id} title={p.name} truncate
              line={`${formatINR(Number(p.price))} · ${p.duration_days ? formatDays(p.duration_days) : 'one time'} · ${p.kind === 'PERSONAL_TRAINING' ? 'Training' : 'Service'}`}
              status={p.is_active ? undefined : { label: 'Inactive', tone: 'neutral' }} />
          ))}
        </RowGroup>
      )}
    </>
  )
}
