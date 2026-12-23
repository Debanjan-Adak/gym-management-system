import { plainContact } from '@/features/reception/contactPlain'
import { ContactIcons } from '@/components/shared/ContactIcons'
import { useGymProfile } from '@/features/public/api'
import { dueText, planText } from '@/features/staff/comms/wa-text'
import { Clock, HourglassMedium, Money, WhatsappLogo } from '@phosphor-icons/react'
import { btn } from '@/components/shared/styles'
import { waHref } from '@/lib/contact'
import { shortDate } from '@/lib/short'
import { openNewBill } from '@/features/staff/windows'
import { useState, type ReactNode } from 'react'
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

/** Late in words: "7 days late", "due today", "due 29 Dec". */
const lateText = (r: Due) => (r.days_overdue > 0 ? `${r.days_overdue} ${r.days_overdue === 1 ? 'day' : 'days'} late` : r.days_overdue === 0 ? 'due today' : `due ${shortDate(r.due_on)}`)
const leftText = (n: number) => (n < 0 ? 'ended' : n === 0 ? 'ends today' : `${n + 1} days left`)

/** WhatsApp beside a row, with the reminder already written. */
function Remind({ phone, name, text }: { phone: string | null; name: string | null; text: string }) {
  return <span className={plainContact}><ContactIcons phone={phone} name={name} text={text} only="whatsapp" /></span>
}

/** Under an opened row: the reminder on WhatsApp, then the place to act on it. */
function RowActions({ phone, text, children }: { phone: string | null; text: string; children: ReactNode }) {
  const wa = waHref(phone, text)
  return (
    <div className="flex w-full flex-col gap-2 sm:flex-row-reverse">
      {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={btn('primary', 'cta', 'sm:flex-1')}><WhatsappLogo weight="fill" aria-hidden="true" />Remind on WhatsApp</a>}
      {children}
    </div>
  )
}

const dueColumns: Column<Due>[] = [
  { key: 'member', label: 'Member', csv: (r) => r.member_name || 'Member' },
  { key: 'phone', label: 'Phone', csv: (r) => r.member_phone, detail: true },
  { key: 'bill', label: 'Bill', csv: (r) => r.invoice_number, detail: true },
  { key: 'items', label: 'For', csv: (r) => r.kinds.map((k) => KIND_LABEL[k] ?? k).join(', ') },
  { key: 'due', label: 'Pay by', csv: (r) => r.due_on, show: (r) => dateOf(r.due_on), detail: true },
  { key: 'late', label: 'Late', csv: (r) => r.days_overdue, show: lateText, brief: 'line' },
  { key: 'total', label: 'Total', csv: (r) => Number(r.total), show: (r) => formatINR(Number(r.total)), num: true, detail: true },
  { key: 'paid', label: 'Paid', csv: (r) => Number(r.amount_paid), show: (r) => formatINR(Number(r.amount_paid)), num: true, detail: true },
  { key: 'left', label: 'Left to pay', csv: (r) => Number(r.balance), show: (r) => formatINR(Number(r.balance)), num: true, brief: 'end' },
]

const renewalColumns: Column<Renewal>[] = [
  { key: 'member', label: 'Member', csv: (r) => r.member_name || 'Member' },
  { key: 'phone', label: 'Phone', csv: (r) => r.member_phone, detail: true },
  { key: 'plan', label: 'Plan', csv: (r) => r.plan_name, brief: 'line' },
  { key: 'end', label: 'Ends on', csv: (r) => r.end_date, show: (r) => dateOf(r.end_date), detail: true },
  { key: 'left', label: 'Left', csv: (r) => (r.days_left < 0 ? r.days_left : r.days_left + 1), show: (r) => leftText(r.days_left), brief: 'end' },
  { key: 'bill', label: 'Renewal bill', csv: (r) => r.renewal_invoice_number ?? '', show: (r) => r.renewal_invoice_number ?? 'Not made', detail: true },
]

/** Memberships ending soon with no renewal yet. */
function Renewals({ days }: { days: number }) {
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const renewals = useRenewalsDue(days)
  const ends = (r: Renewal) => planText(r.member_name, r.plan_name, r.days_left, gym)
  return (
    <Loading q={renewals}>
      {() => (
        <ReportTable
          title={`Ending in ${days} days`}
          columns={renewalColumns}
          rows={renewals.data ?? []}
          filename="renewals-due.csv"
          empty="No renewals due"
          rowEnd={(r) => <Remind phone={r.member_phone} name={r.member_name} text={ends(r)} />}
          actions={(r) => <RowActions phone={r.member_phone} text={ends(r)}><button type="button" onClick={() => openNewBill(r.member_user_id)} className={btn('secondary', 'cta', 'sm:flex-1')}>Renew plan</button></RowActions>}
        />
      )}
    </Loading>
  )
}

/** The front desk's own page for them, a tab beside Dues. */
export function PlansEndingPage() {
  const [days, setDays] = useState<'7' | '15' | '30'>('15')
  return (
    <>
      <PageHead title="Plans ending" />
      <div className="mb-4">
        <FilterTabs label="Ending within" value={days} onChange={setDays} tabs={[{ id: '7', label: '7 days' }, { id: '15', label: '15 days' }, { id: '30', label: '30 days' }]} />
      </div>
      <Renewals days={Number(days)} />
    </>
  )
}

/** What is owed in all, how much of it is late, then plan dues, PT dues and memberships ending soon with no renewal yet. Each table exports to CSV. */
function DuesReport() {
  const [tab, setTab] = useState<Tab>('PLAN')
  // The front desk has Plans ending as a page of its own.
  const desk = useLocation().pathname.startsWith('/reception')
  const area = desk ? '/reception' : '/owner'
  const gym = useGymProfile().data?.gym_name ?? 'the gym'
  const owes = (r: Due) => dueText(r.member_name, Number(r.balance), r.invoice_number, dateOf(r.due_on), gym)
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
        <Block tone="yellow" icon={HourglassMedium} label={desk ? 'Plans ending' : 'Renewals'} loading={renewals.isPending} figure={renewals.data ? String(renewals.data.length) : '–'} note="Within 15 days" {...(desk ? { to: '/reception/ending' } : { onOpen: () => setTab('RENEWALS') })} />
      </div>
      <div>
        <FilterTabs<Tab>
          label="Dues report"
          value={tab}
          onChange={setTab}
          tabs={[{ id: 'PLAN', label: 'Plans' }, { id: 'PT', label: 'PT' }, ...(desk ? [] : [{ id: 'RENEWALS' as const, label: 'Renewals' }])]}
        />
      </div>
      {tab === 'RENEWALS' ? (
        <Renewals days={15} />
      ) : (
        <Loading q={dues}>
          {() => (
              <ReportTable
                title={tab === 'PLAN' ? 'Unpaid plan bills' : 'Unpaid PT bills'}
                columns={dueColumns}
                rows={dues.data ?? []}
                filename={tab === 'PLAN' ? 'plan-dues.csv' : 'pt-dues.csv'}
                empty="Nothing due"
                rowEnd={(r) => <Remind phone={r.member_phone} name={r.member_name} text={owes(r)} />}
                actions={(r) => <RowActions phone={r.member_phone} text={owes(r)}><Link to={`${area}/bills?bill=${r.invoice_id}`} className={btn('secondary', 'cta', 'sm:flex-1')}>Open bill</Link></RowActions>}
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
