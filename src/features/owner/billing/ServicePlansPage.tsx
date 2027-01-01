import { Unavailable } from '@/components/shared/Unavailable'
import { useState } from 'react'
import { Barbell, Handshake, Plus } from '@phosphor-icons/react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { Window } from '@/components/shared/Window'
import { Outlet } from 'react-router'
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
      <Window open={adding} title="New PT plan or service" size="lg" onClose={() => setAdding(false)}><NewServicePlanForm onClose={() => setAdding(false)} /></Window>
      <Outlet />
      {query.isLoadingError ? (
        <Unavailable error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <RowGroup title="Plans" count={query.data?.length} loading={query.isPending} empty="No PT plans yet">
          {query.data?.map((p) => (
            <Row key={p.id} to={p.id} title={p.name} icon={p.kind === 'PERSONAL_TRAINING' ? Barbell : Handshake}
              line={<><span className="money">{formatINR(Number(p.price))}</span> · {p.duration_days ? formatDays(p.duration_days) : 'one time'} · {p.kind === 'PERSONAL_TRAINING' ? 'Training' : 'Service'}</>}
              status={p.is_active ? undefined : { label: 'Inactive', tone: 'neutral' }} />
          ))}
        </RowGroup>
      )}
    </>
  )
}
