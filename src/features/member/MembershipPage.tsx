import { ListCard, ListRow, RowHead } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatDate, formatINR } from '@/lib/format'
import { useMyPayments } from './api'
import { MembershipCard } from './MembershipCard'

export default function MembershipPage() {
  const payments = useMyPayments()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Membership</h1>
      <MembershipCard />

      <h2 className="mb-3 mt-8 text-xl font-bold">Payments</h2>
      <QueryList query={payments} emptyTitle="No payments recorded yet">
        {(rows) => (
          <ListCard>
            {rows.map((p) => (
              <ListRow key={p.id}>
                <RowHead
                  title={<span className="font-dot text-xl leading-none">{formatINR(p.amount)}</span>}
                  aside={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{p.status === 'SUCCESS' ? 'Paid' : p.status === 'PENDING' ? 'Pending' : 'Failed'}</span>}
                  sub={`${p.payment_method.replace('_', ' ').toLowerCase()} · ${formatDate(p.paid_at ?? p.created_at)}`}
                />
              </ListRow>
            ))}
          </ListCard>
        )}
      </QueryList>
    </>
  )
}
