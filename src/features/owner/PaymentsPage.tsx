import { QueryList } from '@/components/shared/QueryState'
import { formatDate, formatINR } from '@/lib/format'
import { useDirectory, usePayments } from './api'

const STATUS: Record<string, string> = { SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' }

export default function PaymentsPage() {
  const query = usePayments()
  const directory = useDirectory()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Payments</h1>
      <QueryList query={query} emptyTitle="No payments recorded yet." emptyHint="Payments appear here once the front desk records them.">
        {(rows) => (
          <ul className="flex flex-col gap-[var(--tile-gap)]">
            {rows.map((p) => {
              const person = directory.data?.get(p.member_user_id)
              return (
                <li key={p.id} className="cv-auto flex items-center justify-between gap-3 rounded-[var(--radius-lg)] border bg-card p-4">
                  <div className="min-w-0">
                    <p className="font-semibold">{formatINR(p.amount)}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {person?.full_name ?? person?.email ?? 'Member'} · {p.payment_method.replace('_', ' ')} · {formatDate(p.paid_at ?? p.created_at)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs">{STATUS[p.status] ?? p.status}</span>
                </li>
              )
            })}
          </ul>
        )}
      </QueryList>
    </>
  )
}
