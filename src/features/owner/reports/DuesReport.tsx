import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Block, PageHead } from '@/components/kit'
import { formatDate, formatINR } from '@/lib/format'
import { KIND_LABEL, useDues, useRenewalsDue, type DueKind } from '@/features/staff/billing-api'
import { Loading, ReportTable, type Column } from './ReportTable'

type Tab = 'PLAN' | 'PT' | 'RENEWALS'
const dateOf = (d: string) => formatDate(`${d}T00:00:00+05:30`)


type Due = NonNullable<ReturnType<typeof useDues>['data']>[number]
type Renewal = NonNullable<ReturnType<typeof useRenewalsDue>['data']>[number]

/** Links to the member page of whichever area shows this report (owner or reception). */
function MemberLink({ id, name }: { id: string; name: string | null }) {
  const area = useLocation().pathname.startsWith('/reception') ? 'reception' : 'owner'
  return <Link to={`/${area}/members/${id}`} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">{name || 'Member'}</Link>
}
const memberLink = (id: string, name: string | null) => <MemberLink id={id} name={name} />

const dueColumns: Column<Due>[] = [
  { key: 'member', label: 'Member', csv: (r) => r.member_name, show: (r) => memberLink(r.member_user_id, r.member_name) },
  { key: 'phone', label: 'Phone', csv: (r) => r.member_phone },
  { key: 'bill', label: 'Bill', csv: (r) => r.invoice_number },
  { key: 'items', label: 'Items', csv: (r) => r.kinds.map((k) => KIND_LABEL[k] ?? k).join(', ') },
  { key: 'due', label: 'Pay by', csv: (r) => r.due_on, show: (r) => dateOf(r.due_on) },
  { key: 'late', label: 'Days late', csv: (r) => r.days_overdue, num: true },
  { key: 'total', label: 'Total', csv: (r) => Number(r.total), show: (r) => formatINR(Number(r.total)), num: true },
  { key: 'paid', label: 'Paid', csv: (r) => Number(r.amount_paid), show: (r) => formatINR(Number(r.amount_paid)), num: true },
  { key: 'left', label: 'Left to pay', csv: (r) => Number(r.balance), show: (r) => formatINR(Number(r.balance)), num: true },
]

const renewalColumns: Column<Renewal>[] = [
  { key: 'member', label: 'Member', csv: (r) => r.member_name, show: (r) => memberLink(r.member_user_id, r.member_name) },
  { key: 'phone', label: 'Phone', csv: (r) => r.member_phone },
  { key: 'plan', label: 'Plan', csv: (r) => r.plan_name },
  { key: 'end', label: 'Ends on', csv: (r) => r.end_date, show: (r) => dateOf(r.end_date) },
  { key: 'left', label: 'Days left', csv: (r) => r.days_left, num: true },
  { key: 'bill', label: 'Renewal bill', csv: (r) => r.renewal_invoice_number ?? '', show: (r) => r.renewal_invoice_number ?? 'Not made' },
]

/** Plan dues, PT dues and memberships ending soon with no renewal yet. Each table exports to CSV. */
export function DuesReport() {
  const [tab, setTab] = useState<Tab>('PLAN')
  const dues = useDues(tab === 'RENEWALS' ? null : (tab as DueKind))
  const renewals = useRenewalsDue(15)
  const owed = (dues.data ?? []).reduce((s, r) => s + Number(r.balance), 0)

  return (
    <section className="flex flex-col gap-3">
      <div className="overflow-x-auto">
        <FilterTabs<Tab>
          label="Dues report"
          value={tab}
          onChange={setTab}
          tabs={[{ id: 'PLAN', label: 'Plan due' }, { id: 'PT', label: 'PT due' }, { id: 'RENEWALS', label: 'Renewals due', count: renewals.data?.length }]}
        />
      </div>
      {tab === 'RENEWALS' ? (
        <Loading q={renewals}>
          {() => (
            <ReportTable
              title="Ending in 15 days"
              columns={renewalColumns}
              rows={renewals.data ?? []}
              filename="renewals-due.csv"
              empty="No renewals due"
            />
          )}
        </Loading>
      ) : (
        <Loading q={dues}>
          {() => (
            <>
              {owed > 0 && <Block tone="orange" size="wide" label="To collect" figure={formatINR(owed)} />}
              <ReportTable
                title={tab === 'PLAN' ? 'Unpaid plan bills' : 'Unpaid PT bills'}
                columns={dueColumns}
                rows={dues.data ?? []}
                filename={tab === 'PLAN' ? 'plan-dues.csv' : 'pt-dues.csv'}
                empty="Nothing due"
              />
            </>
          )}
        </Loading>
      )}
    </section>
  )
}

export default function DuesPage() {
  return (
    <>
      <PageHead title="Dues" />
      <DuesReport />
    </>
  )
}
