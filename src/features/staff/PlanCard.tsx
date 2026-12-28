import { CreditCard, Receipt, Snowflake, WhatsappLogo } from '@phosphor-icons/react'
import { useState } from 'react'
import { Sheet } from '@/components/shared/Sheet'
import { PLAN_ICON } from '@/components/shared/PlanKindIcon'
import { btn, tagCls, type Tone } from '@/components/shared/styles'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { daysLeftText, planDaysLeft } from '../owner/ist'
import { BillReady } from './BillSend'
import { useMemberInvoices } from './billing-api'
import { BillForm } from './InvoicesPanel'
import { FreezeSheet } from './MembershipPanel'
import { QuickAction } from './QuickAction'
import { blockWords, planMoney, renewalBlock } from './renewal'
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
  const [paidId, setPaidId] = useState<string | null>(null)

  if (subs.isPending) return <div aria-busy="true" aria-label="Loading plan" className="skeleton h-56 rounded-[var(--radius-lg)]" />
  if (subs.isLoadingError) return <p role="alert" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4 text-base">Couldn&apos;t load the plan. <button type="button" onClick={() => subs.refetch()} className="min-h-11 underline">Try again</button></p>

  const of = (...status: string[]) => subs.data.find((s) => status.includes(s.status))
  const sub = of('ACTIVE', 'FROZEN') ?? of('PENDING_PAYMENT') ?? of('SCHEDULED') ?? of('EXPIRED')
  const { bill, due, others, toPay } = planMoney(bills.data ?? [], sub?.id)
  const block = bills.data ? renewalBlock(subs.data, bills.data) : null
  const paidSheet = paidId && <Sheet open onClose={() => setPaidId(null)} title="Payment saved"><BillReady billId={paidId} /></Sheet>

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
    : { label: daysLeftText(left), tone: left <= 7 ? 'warn' : 'good' }
  const price = bill ? Number(bill.total) : sub.final_amount == null ? null : Number(sub.final_amount)
  // This plan's money only; other unpaid bills have their own line below.
  const facts: [string, string, string][] = [
    ['Price', price == null ? 'Not set' : formatINR(price), price == null ? '' : 'money'],
    ...(bill && Number(bill.discount_amount) > 0 ? [['Discount', formatINR(Number(bill.discount_amount)), 'money'] as [string, string, string]] : []),
    ...(bill ? [[due > 0 ? 'Paid' : 'Paid in full', formatINR(Number(bill.amount_paid)), 'money'] as [string, string, string]] : []),
    ...(due > 0 ? [['Due on this plan', formatINR(due), 'text-destructive'] as [string, string, string]] : []),
  ]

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
        {facts.map(([k, v, look]) => (
          <div key={k} className="min-w-0"><dt className="kit-note text-base">{k}</dt><dd className={`text-lg font-extrabold leading-6 tabular-nums [overflow-wrap:anywhere] ${look}`}>{v}</dd></div>
        ))}
      </dl>
      {others.count > 0 && <p className="text-base font-bold text-destructive">{others.count} other {others.count === 1 ? 'bill' : 'bills'} unpaid: {formatINR(others.amount)}</p>}
      {canSell && block?.why === 'waiting' && <p role="status" className="text-base font-bold">{blockWords(block)}</p>}
      {canSell && (
        <>
          {toPay
            ? <button type="button" onClick={() => setPaying(true)} className={btn('primary', 'lg', 'w-full')}><CreditCard weight="fill" aria-hidden="true" />Collect {formatINR(Number(toPay.total) - Number(toPay.amount_paid))}</button>
            : !block && bills.data && <button type="button" onClick={() => openNewBill(memberId)} className={btn('primary', 'lg', 'w-full')}><Receipt weight="fill" aria-hidden="true" />Renew plan</button>}
          {(toPay || bill || sub.status === 'ACTIVE') && (
            <div role="group" aria-label="Plan actions" className="-mx-2 grid auto-cols-fr grid-flow-col">
              {bill && <QuickAction label="Send bill" Icon={WhatsappLogo} colour="#25D366" onClick={() => setSending(true)} />}
              {sub.status === 'ACTIVE' && <QuickAction label="Freeze" Icon={Snowflake} onClick={() => setFreezing(true)} />}
            </div>
          )}
        </>
      )}
      {toPay && (
        <Sheet open={paying} onClose={() => setPaying(false)} title="Add payment">
          <BillForm key={`${toPay.id}-${toPay.amount_paid}`} bill={toPay} mode="pay" onClose={() => setPaying(false)} onPaid={(id) => { setPaying(false); setPaidId(id) }} />
        </Sheet>
      )}
      {bill && <Sheet open={sending} onClose={() => setSending(false)} title="Send bill"><BillReady billId={bill.id} /></Sheet>}
      {paidSheet}
      <FreezeSheet id={sub.id} open={freezing} onClose={() => setFreezing(false)} />
    </section>
  )
}
