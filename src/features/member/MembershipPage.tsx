import { ArrowClockwise, Money } from '@phosphor-icons/react'
import { useState } from 'react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { btn } from '@/components/shared/styles'
import { formatINR } from '@/lib/format'
import { pickCurrent, useMyPayments, useMySubscriptions } from './api'
import { shortDate } from './dates'
import { Pager } from './HomeCarousel'
import { MembershipCard } from './MembershipCard'

const METHOD: Record<string, string> = { UPI: 'UPI', CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank' }
const STATUS = { SUCCESS: { label: 'Paid', tone: 'good' }, PENDING: { label: 'Pending', tone: 'warn' }, FAILED: { label: 'Failed', tone: 'bad' } } as const
const FIRST = 6

export default function MembershipPage() {
  const payments = useMyPayments()
  const [all, setAll] = useState(false)
  const subs = useMySubscriptions().data ?? []
  const current = pickCurrent(subs)
  // A renewal already bought, or a second running plan, gets a page of its own.
  const others = subs.filter((s) => s.id !== current?.id && ['ACTIVE', 'FROZEN', 'SCHEDULED', 'PENDING_PAYMENT'].includes(s.status))
  const pages = [
    { key: current?.id ?? 'plan', node: <MembershipCard /> },
    ...others.map((s) => ({ key: s.id, node: <MembershipCard tone="lilac" sub={s} /> })),
  ]
  const yogaClasses = current?.plan_kind === 'GYM' ? current.yoga_classes_left : 0
  const rows = payments.data ?? []
  return (
    <>
      <PageHead title="Plan" />
      <div className="flex flex-col gap-2">
        <div className="min-w-0 lg:max-w-md">
          <Pager label="Plans" dots="top" pages={pages} />
        </div>
        {yogaClasses > 0 && <p className="text-base text-muted-foreground">{yogaClasses} yoga {yogaClasses === 1 ? 'class' : 'classes'} left</p>}
        <RowGroup
          title="Payments"
          count={rows.length || undefined}
          loading={payments.isPending}
          empty={payments.isError ? 'Couldn’t load your payments. Try again.' : 'No payments yet.'}
          action={payments.isError ? { label: 'Try again', Icon: ArrowClockwise, onClick: () => void payments.refetch() } : undefined}
        >
          {rows.slice(0, all ? undefined : FIRST).map((p) => (
            <Row
              key={p.id}
              icon={Money}
              title={formatINR(p.amount)}
              line={`${METHOD[p.payment_method] ?? p.payment_method.replace(/_/g, ' ').toLowerCase()} · ${shortDate(p.paid_at ?? p.created_at)}`}
              status={STATUS[p.status as keyof typeof STATUS] ?? { label: p.status, tone: 'neutral' }}
            />
          ))}
        </RowGroup>
        {!all && rows.length > FIRST && <button type="button" onClick={() => setAll(true)} className={btn('secondary', 'lg')}>Show all {rows.length} payments</button>}
      </div>
    </>
  )
}
