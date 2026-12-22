import { Money } from '@phosphor-icons/react'
import { Amount, Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatINR } from '@/lib/format'
import { useMyPayments } from './api'
import { shortDate } from './dates'
import { MembershipCard } from './MembershipCard'
import MemberCard from './card/MemberCardPage'

const METHOD: Record<string, string> = { UPI: 'UPI', CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank transfer' }

export default function MembershipPage() {
  const payments = useMyPayments()
  return (
    <>
      <MemberCard title="Membership" />
      <div className="mt-4"><MembershipCard /></div>

      <div className="mt-6">
        <QueryList query={payments} emptyTitle="No payments recorded yet">
          {(rows) => (
            <ListCard title="Payments">
              {rows.map((p) => (
                <CompactRow
                  key={p.id}
                  avatar={<Avatar><Money size={22} /></Avatar>}
                  title={METHOD[p.payment_method] ?? p.payment_method.replace(/_/g, ' ').toLowerCase()}
                  tag={p.status === 'SUCCESS' ? undefined : <RowTag tone="warn">{p.status === 'PENDING' ? 'Pending' : 'Failed'}</RowTag>}
                  meta={shortDate(p.paid_at ?? p.created_at)}
                  value={<Amount value={formatINR(p.amount)} />}
                />
              ))}
            </ListCard>
          )}
        </QueryList>
      </div>
    </>
  )
}
