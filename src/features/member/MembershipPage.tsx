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
      <p className="mt-3 text-sm text-muted-foreground">To renew or freeze, ask at the front desk.</p>

      <h2 className="mb-3 mt-8 text-xl font-extrabold">Payments</h2>
      <QueryList query={payments} emptyTitle="No payments recorded yet.">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {rows.map((p) => (
              <li key={p.id} className="cv-auto flex items-center justify-between rounded-[var(--radius-lg)] border bg-card p-4">
                <div>
                  <p className="font-semibold">{formatINR(p.amount)}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.payment_method.replace('_', ' ')} · {formatDate(p.paid_at ?? p.created_at)}
                  </p>
                </div>
                <span className="rounded-full bg-secondary px-3 py-1 text-xs">{p.status === 'SUCCESS' ? 'Paid' : p.status === 'PENDING' ? 'Pending' : 'Failed'}</span>
              </li>
            ))}
          </ul>
        )}
      </QueryList>
    </>
  )
}
