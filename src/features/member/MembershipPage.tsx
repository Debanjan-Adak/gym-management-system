import { ArrowClockwise, Money } from '@phosphor-icons/react'
import { useState } from 'react'
import { PageHead, Row, RowGroup } from '@/components/kit'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { formatINR } from '@/lib/format'
import { pickCurrent, useMyPayments, useMySubscriptions } from './api'
import { shortDate } from './dates'
import { SlidePager } from '@/components/shared/SlidePager'
import { MembershipCard } from './MembershipCard'
import { MyBills } from './MyBills'

const METHOD: Record<string, string> = { UPI: 'UPI', CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank' }
const STATUS = { SUCCESS: { label: 'Paid', tone: 'good' }, PENDING: { label: 'Pending', tone: 'warn' }, FAILED: { label: 'Failed', tone: 'bad' } } as const
const PER_PAGE = 5

export default function MembershipPage() {
  const payments = useMyPayments()
  const subs = useMySubscriptions().data ?? []
  const current = pickCurrent(subs)
  // A renewal already bought, or a second running plan, gets a page of its own.
  const others = subs.filter((s) => s.id !== current?.id && ['ACTIVE', 'FROZEN', 'SCHEDULED', 'PENDING_PAYMENT'].includes(s.status))
  const pages = [
    { key: current?.id ?? 'plan', node: <MembershipCard /> },
    ...others.map((s) => ({ key: s.id, node: <MembershipCard tone="lilac" sub={s} /> })),
  ]
  const [tab, setTab] = useState<'bills' | 'payments'>('bills')
  const paged = usePaged(payments.data ?? [], PER_PAGE)
  return (
    <>
      <PageHead title="Plan" />
      <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[28rem_minmax(0,1fr)] lg:items-start lg:gap-4">
        <div className="min-w-0"><SlidePager label="Plans" dots="below" pages={pages} /></div>
        <div className="flex min-w-0 flex-col gap-2">
        <FilterTabs label="Bills and payments" value={tab} onChange={setTab} tabs={[{ id: 'bills', label: 'Bills' }, { id: 'payments', label: 'Payments' }]} />
        {tab === 'bills' ? <MyBills /> : (
        <>
        {/* Money is green; an amount still owed is red. */}
        <RowGroup
          className="[&_li_.flex-1>span:first-child]:text-money [&_li:has([data-owed])_.flex-1>span:first-child]:text-[var(--danger)]"
          title="Payments"
          bare
          loading={payments.isPending}
          empty={payments.isLoadingError ? 'Couldn’t load your payments. Try again.' : 'No payments yet.'}
          action={payments.isLoadingError ? { label: 'Try again', Icon: ArrowClockwise, onClick: () => void payments.refetch() } : undefined}
        >
          {paged.rows.map((p) => (
            <Row
              key={p.id}
              icon={Money}
              title={formatINR(p.amount)}
              line={<span data-owed={p.status === 'PENDING' || undefined}>{`${METHOD[p.payment_method] ?? p.payment_method.replace(/_/g, ' ').toLowerCase()} · ${shortDate(p.paid_at ?? p.created_at)}`}</span>}
              status={STATUS[p.status as keyof typeof STATUS] ?? { label: p.status, tone: 'neutral' }}
            />
          ))}
        </RowGroup>
        <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
        </>
        )}
        </div>
      </div>
    </>
  )
}
