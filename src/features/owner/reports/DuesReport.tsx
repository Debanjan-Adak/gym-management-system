import { plainContact } from '@/features/reception/contactPlain'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { useGymProfile } from '@/features/public/api'
import { dueText, planText } from '@/features/staff/comms/wa-text'
import { Clock, HourglassMedium, Money } from '@phosphor-icons/react'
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
/** The member, with their WhatsApp beside the name and the reminder already written. */
function Remind({ id, phone, name, text }: { id: string; phone: string | null; name: string | null; text: (gym: string) => string }) {
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  return (
    <span className={`flex items-center justify-between gap-2 ${plainContact}`}>
      <MemberLink id={id} name={name} />
      <ContactIcons phone={phone} name={name} text={text(gym)} only="whatsapp" />
    </span>
  )
}

const dueColumns: Column<Due>[] = [
  { key: 'member', label: 'Member', csv: (r) => r.member_name, show: (r) => <Remind id={r.member_user_id} phone={r.member_phone} name={r.member_name} text={(gym) => dueText(r.member_name, Number(r.balance), r.invoice_number, dateOf(r.due_on), gym)} /> },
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
  { key: 'member', label: 'Member', csv: (r) => r.member_name, show: (r) => <Remind id={r.member_user_id} phone={r.member_phone} name={r.member_name} text={(gym) => planText(r.member_name, r.plan_name, r.days_left, gym)} /> },
  { key: 'phone', label: 'Phone', csv: (r) => r.member_phone },
  { key: 'plan', label: 'Plan', csv: (r) => r.plan_name },
  { key: 'end', label: 'Ends on', csv: (r) => r.end_date, show: (r) => dateOf(r.end_date) },
  { key: 'left', label: 'Days left', csv: (r) => r.days_left, num: true },
  { key: 'bill', label: 'Renewal bill', csv: (r) => r.renewal_invoice_number ?? '', show: (r) => r.renewal_invoice_number ?? 'Not made' },
]

/** What is owed in all, how much of it is late, then plan dues, PT dues and memberships ending soon with no renewal yet. Each table exports to CSV. */
function DuesReport() {
  const [tab, setTab] = useState<Tab>('PLAN')
  const dues = useDues(tab === 'RENEWALS' ? null : (tab as DueKind))
  const renewals = useRenewalsDue(15)
  const all = useDues(null)
  const owed = (all.data ?? []).reduce((s, r) => s + Number(r.balance), 0)
  const people = new Set(all.data?.map((r) => r.member_user_id)).size
  const late = all.data?.filter((r) => r.days_overdue > 0).length

  return (
    <section className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
        <Block tone="orange" icon={Money} label="To collect" loading={all.isPending} figure={all.data ? formatINR(owed) : '–'} className="kit-span max-lg:col-span-2"
          note={all.isError ? 'Couldn’t load' : people ? `From ${people} ${people === 1 ? 'member' : 'members'}` : 'Nobody owes'} />
        <Block tone="pink" icon={Clock} label="Late" loading={all.isPending} figure={late == null ? '–' : String(late)} note="Past the date" />
        <Block tone="yellow" icon={HourglassMedium} label="Renewals" loading={renewals.isPending} figure={renewals.data ? String(renewals.data.length) : '–'} note="Within 15 days" onOpen={() => setTab('RENEWALS')} />
      </div>
      <div>
        <FilterTabs<Tab>
          label="Dues report"
          value={tab}
          onChange={setTab}
          tabs={[{ id: 'PLAN', label: 'Plan due' }, { id: 'PT', label: 'PT due' }, { id: 'RENEWALS', label: 'Renewals' }]}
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
              <ReportTable
                title={tab === 'PLAN' ? 'Unpaid plan bills' : 'Unpaid PT bills'}
                columns={dueColumns}
                rows={dues.data ?? []}
                filename={tab === 'PLAN' ? 'plan-dues.csv' : 'pt-dues.csv'}
                empty="Nothing due"
              />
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
