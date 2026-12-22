import { CreditCard, Receipt, Snowflake, WhatsappLogo } from '@phosphor-icons/react'
import { useState } from 'react'
import { Sheet } from '@/components/shared/Sheet'
import { PLAN_ICON } from '@/components/shared/PlanKindIcon'
import { btn, tagCls, type Tone } from '@/components/shared/styles'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { toast } from '@/lib/toast'
import { endsIn, planDaysLeft } from '../owner/ist'
import { sendBill } from './bill-share'
import { useMemberInvoices } from './billing-api'
import { BillForm } from './InvoicesPanel'
import { FreezeSheet } from './MembershipPanel'
import { QuickAction } from './QuickAction'
import { useMemberSubscriptions } from './staff-api'
import { openNewBill } from './windows'

const day = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000

/** The plan a member is on, first thing on their page: its name, how far through it they are, what it cost and what is
 *  still owed, and the jobs that go with it. One orange button: taking the money while any is due, renewing after that. */
export function PlanCard({ memberId, canSell }: { memberId: string; canSell: boolean }) {
  const subs = useMemberSubscriptions(memberId)
  const bills = useMemberInvoices(memberId)
  const [paying, setPaying] = useState(false)
  const [freezing, setFreezing] = useState(false)
  const [sending, setSending] = useState(false)

  if (subs.isPending) return <div aria-busy="true" aria-label="Loading plan" className="skeleton h-56 rounded-[var(--radius-lg)]" />
  if (subs.isError) return <p role="alert" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4 text-base">Couldn&apos;t load the plan. <button type="button" onClick={() => subs.refetch()} className="min-h-11 underline">Try again</button></p>

  const of = (...status: string[]) => subs.data.find((s) => status.includes(s.status))
  const sub = of('ACTIVE', 'FROZEN') ?? of('PENDING_PAYMENT') ?? of('SCHEDULED') ?? of('EXPIRED')
  const live = (bills.data ?? []).filter((b) => b.status !== 'VOID')
  const bill = sub && live.find((b) => b.invoice_lines.some((l) => l.subscription_id === sub.id))
  const owing = live.filter((b) => b.status === 'DUE')
  const due = owing.reduce((n, b) => n + Number(b.total) - Number(b.amount_paid), 0)
  const toPay = owing.find((b) => b.id === bill?.id) ?? owing[owing.length - 1]

  if (!sub) {
    return (
      <section aria-label="Plan" className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
        <h2 className="text-xl font-extrabold leading-7">No plan yet</h2>
        {canSell && <button type="button" onClick={() => openNewBill(memberId)} className={btn('primary', 'lg', 'w-full')}>Sell a plan</button>}
      </section>
    )
  }

  const Icon = PLAN_ICON[sub.plan_kind]
  const left = planDaysLeft(sub.end_date)
  const span = Math.max(1, day(sub.end_date) - day(sub.start_date))
  const done = Math.min(100, Math.max(0, ((span - left) / span) * 100))
  const state: { label: string; tone: Tone } =
    sub.status === 'FROZEN' ? { label: 'Frozen', tone: 'info' }
    : sub.status === 'PENDING_PAYMENT' ? { label: 'Awaiting payment', tone: 'warn' }
    : sub.status === 'SCHEDULED' ? { label: 'Starts soon', tone: 'info' }
    : sub.status === 'EXPIRED' || left < 0 ? { label: 'Ended', tone: 'bad' }
    : left <= 7 ? { label: endsIn(left), tone: 'warn' }
    : { label: `${left} days left`, tone: 'good' }
  const price = bill ? Number(bill.total) : sub.final_amount == null ? null : Number(sub.final_amount)
  const facts: [string, string, boolean?][] = [
    ['Price', price == null ? 'Not set' : formatINR(price)],
    ...(bill && Number(bill.discount_amount) > 0 ? [['Discount', formatINR(Number(bill.discount_amount))] as [string, string]] : []),
    ...(bill ? [['Paid', formatINR(Number(bill.amount_paid))] as [string, string]] : []),
    [due > 0 && bill && Number(bill.total) - Number(bill.amount_paid) !== due ? 'Due in all' : 'Due', bills.data ? formatINR(due) : '…', due > 0],
  ]
  const share = async () => {
    if (!bill) return
    setSending(true)
    try { await sendBill(bill) } catch { toast({ tone: 'info', title: 'Couldn’t make the PDF' }) }
    setSending(false)
  }

  return (
    <section aria-label="Plan" className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
      <div className="flex items-start gap-3">
        {Icon && <Icon size={28} weight="fill" className="shrink-0 text-accent" aria-hidden="true" />}
        <h2 className="min-w-0 flex-1 text-xl font-extrabold leading-7 [overflow-wrap:anywhere]">{sub.plan_name_snapshot}</h2>
        <span className={tagCls(state.tone)}>{state.label}</span>
      </div>
      <div>
        <div role="img" aria-label={`${Math.round(done)}% of the plan used`} className="h-2 overflow-hidden rounded-full bg-foreground/15"><div className="h-full rounded-full bg-accent" style={{ width: `${done}%` }} /></div>
        <dl className="mt-2 flex justify-between gap-4 text-base">
          <div><dt className="kit-note inline">From </dt><dd className="inline font-bold">{shortDate(sub.start_date)}</dd></div>
          <div className="text-right"><dt className="kit-note inline">{left < 0 ? 'Ended ' : 'Ends '}</dt><dd className="inline font-bold">{shortDate(sub.end_date)}</dd></div>
        </dl>
      </div>
      <dl className={`grid gap-2 ${facts.length > 3 ? 'grid-cols-2 @lg:grid-cols-4' : 'grid-cols-3'}`}>
        {facts.map(([k, v, bad]) => (
          <div key={k} className="min-w-0"><dt className="kit-note text-base">{k}</dt><dd className={`text-lg font-extrabold leading-6 tabular-nums [overflow-wrap:anywhere] ${bad ? 'text-[var(--danger)]' : ''}`}>{v}</dd></div>
        ))}
      </dl>
      {canSell && (
        <>
          {toPay
            ? <button type="button" onClick={() => setPaying(true)} className={btn('primary', 'lg', 'w-full')}><CreditCard weight="fill" aria-hidden="true" />Add payment</button>
            : <button type="button" onClick={() => openNewBill(memberId)} className={btn('primary', 'lg', 'w-full')}><Receipt weight="fill" aria-hidden="true" />Renew plan</button>}
          {(toPay || bill || sub.status === 'ACTIVE') && (
            <div role="group" aria-label="Plan actions" className="-mx-2 grid auto-cols-fr grid-flow-col">
              {toPay && <QuickAction label="Renew" Icon={Receipt} onClick={() => openNewBill(memberId)} />}
              {bill && <QuickAction label="Send bill" Icon={WhatsappLogo} colour="#25D366" busy={sending} onClick={() => void share()} />}
              {sub.status === 'ACTIVE' && <QuickAction label="Freeze" Icon={Snowflake} onClick={() => setFreezing(true)} />}
            </div>
          )}
        </>
      )}
      {toPay && (
        <Sheet open={paying} onClose={() => setPaying(false)} title="Add payment">
          <BillForm key={`${toPay.id}-${toPay.amount_paid}`} bill={toPay} mode="pay" onClose={() => setPaying(false)} />
        </Sheet>
      )}
      <FreezeSheet id={sub.id} open={freezing} onClose={() => setFreezing(false)} />
    </section>
  )
}
