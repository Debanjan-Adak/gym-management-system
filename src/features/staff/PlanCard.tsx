import { CreditCard, Play, Receipt, Snowflake, WhatsappLogo } from '@phosphor-icons/react'
import { useState } from 'react'
import { Sheet } from '@/components/shared/Sheet'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { PLAN_ICON } from '@/components/shared/PlanKindIcon'
import { btn, tagCls, type Tone } from '@/components/shared/styles'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { daysLeftText, planDaysLeft } from '../owner/ist'
import { Spinner } from '@/components/ui/spinner'
import { BillReady } from './BillSend'
import { useMemberInvoices } from './billing-api'
import { BillForm } from './InvoicesPanel'
import { SubSheets, type SubMode } from './MembershipPanel'
import { cardSub, isLive, moneyLine, owedNames } from './plan-card'
import { blockWords, planMoney, renewalBlock } from './renewal'
import { actionError, useCancelSubscription, useMemberSubscriptions, useOpenFreezes, useUnfreeze } from './staff-api'
import { openNewBill } from './windows'

const day = (d: string) => Date.parse(`${d}T00:00:00Z`) / 86_400_000

/** As tall as the usual card (name, dates, money and buttons), narrow and wide. */
export function PlanCardSkeleton() {
  return <div className="@container"><div aria-busy="true" aria-label="Loading plan" className="skeleton h-[20.5rem] rounded-[var(--radius-lg)] @lg:h-[17rem]" /></div>
}

/** The plan a member is on: its name, how far through it they are, one money statement and the jobs that go with it.
 *  One orange button: taking the money while any is due, renewing after that. `shown` is the person card's status word,
 *  so the card does not say it a second time. */
export function PlanCard({ memberId, canSell, shown }: { memberId: string; canSell: boolean; shown: string }) {
  const subs = useMemberSubscriptions(memberId)
  const bills = useMemberInvoices(memberId)
  const unfreeze = useUnfreeze()
  const cancel = useCancelSubscription()
  const [paying, setPaying] = useState(false)
  const [mode, setMode] = useState<SubMode>(null)
  const [sending, setSending] = useState(false)
  const [paidId, setPaidId] = useState<string | null>(null)
  const sub = cardSub(subs.data ?? [])
  const freezes = useOpenFreezes(sub?.status === 'FROZEN' ? [sub.id] : [])

  if (subs.isPending) return <PlanCardSkeleton />
  if (subs.isLoadingError) return <p role="alert" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4 text-base">Couldn&apos;t load the plan. <button type="button" onClick={() => subs.refetch()} className="min-h-11 underline">Try again</button></p>

  const { bill, due, others, toPay } = planMoney(bills.data ?? [], sub?.id)
  const block = bills.data ? renewalBlock(subs.data, bills.data) : null
  const paidSheet = paidId && <Sheet open onClose={() => setPaidId(null)} title="Payment saved"><BillReady billId={paidId} /></Sheet>

  if (!sub) {
    return (
      <section aria-label="Plan" className="kit-tone-ink kit-card @container flex flex-col items-start gap-4 rounded-[var(--radius-lg)] p-4">
        <h2 className="text-xl font-extrabold leading-7">No plan yet</h2>
        {canSell && <button type="button" onClick={() => openNewBill(memberId)} className={btn('primary', 'lg', 'w-full @lg:w-auto')}>Sell a plan</button>}
        {paidSheet}
      </section>
    )
  }

  const Icon = PLAN_ICON[sub.plan_kind]
  const left = planDaysLeft(sub.end_date)
  const span = Math.max(1, day(sub.end_date) - day(sub.start_date))
  const done = Math.min(100, Math.max(0, ((span - left) / span) * 100))
  const state: { label: string; tone: Tone } | null =
    sub.status === 'FROZEN' ? (shown === 'Frozen' ? null : { label: 'Frozen', tone: 'info' })
    : sub.status === 'PENDING_PAYMENT' ? { label: 'Awaiting payment', tone: 'warn' }
    : sub.status === 'SCHEDULED' ? { label: 'Starts soon', tone: 'info' }
    : sub.status === 'EXPIRED' || left < 0 ? (shown === 'Expired' ? null : { label: 'Ended', tone: 'bad' })
    : { label: daysLeftText(left), tone: left <= 7 ? 'warn' : 'good' }
  const price = bill ? Number(bill.total) : sub.final_amount == null ? null : Number(sub.final_amount)
  const money = bills.isPending ? null : moneyLine({ due, others: { ...others, names: owedNames(bills.data ?? [], bill?.id) }, paid: bill ? Number(bill.amount_paid) : null, price })
  const resumesOn = freezes.data?.get(sub.id)?.scheduled_resume_on
  const resume = sub.status === 'FROZEN'
  const freeze = sub.status === 'ACTIVE' && canSell
  const collect = canSell && toPay
  const renew = canSell && !toPay && !block && !!bills.data
  const send = canSell && !!bill
  const failed = unfreeze.error ?? (mode ? null : cancel.error)

  return (
    <section aria-label="Plan" className="kit-tone-ink kit-card @container flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
      <div className="flex items-center gap-2">
        {Icon && <Icon size={24} weight="fill" className="shrink-0 text-accent" aria-hidden="true" />}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <h2 className="min-w-0 text-xl font-extrabold leading-7 [overflow-wrap:anywhere]">{sub.plan_name_snapshot}</h2>
          {state && <span className={tagCls(state.tone)}>{state.label}</span>}
        </div>
        <RowMenu label="Plan options">
          {(shut) => (
            <>
              <MenuItem onClick={() => { shut(); setMode('view') }}>Plan details</MenuItem>
              {sub.status === 'ACTIVE' && !canSell && <MenuItem onClick={() => { shut(); setMode('freeze') }}>Freeze</MenuItem>}
              {isLive(sub) && <MenuItem danger onClick={() => { shut(); setMode('cancel') }}>Cancel membership</MenuItem>}
            </>
          )}
        </RowMenu>
      </div>
      <div>
        <div role="img" aria-label={`${Math.round(done)}% of the plan used`} className="h-2 overflow-hidden rounded-full bg-foreground/15"><div className="h-full rounded-full bg-accent" style={{ width: `${done}%` }} /></div>
        <p className="mt-2 flex justify-between gap-4 text-base font-bold">
          <span><span className="sr-only">From </span>{shortDate(sub.start_date)}</span>
          <span><span className="sr-only">to </span>{shortDate(sub.end_date)}</span>
        </p>
        {resume && resumesOn && <p className="kit-note text-base">Resumes {shortDate(resumesOn)}</p>}
      </div>
      {bills.isPending && <div aria-busy="true" aria-label="Loading money" className="skeleton h-16 w-40 rounded-[var(--radius-md)]" />}
      {money?.kind === 'owed' && (
        <div>
          <p className="dot-num text-4xl text-destructive"><span className="sr-only">Owed </span>{formatINR(money.amount)}</p>
          <p className="mt-2 text-base">{money.line}</p>
        </div>
      )}
      {money?.kind === 'paid' && <p className="money text-xl font-extrabold">{formatINR(money.amount)} paid</p>}
      {money?.kind === 'price' && <p className="text-xl font-extrabold"><span className="money">{formatINR(money.amount)}</span> price</p>}
      {canSell && block?.why === 'waiting' && <p role="status" className="text-base font-bold">{blockWords(block)}</p>}
      {failed && <p role="alert" className="text-base text-[var(--danger)]">{actionError(failed, "That didn't work. Try again.")}</p>}
      {(collect || renew || send || freeze || resume) && (
        <div className="flex flex-col gap-2 @lg:flex-row @lg:flex-wrap">
          {collect && <button type="button" onClick={() => setPaying(true)} className={btn('primary', 'lg', 'w-full @lg:w-auto')}><CreditCard size={20} weight="fill" aria-hidden="true" />Add payment</button>}
          {renew && <button type="button" onClick={() => openNewBill(memberId)} className={btn('primary', 'lg', 'w-full @lg:w-auto')}><Receipt size={20} weight="fill" aria-hidden="true" />Renew plan</button>}
          {(send || freeze || resume) && (
            <div role="group" aria-label="Plan actions" className="flex flex-wrap gap-2 *:flex-auto @lg:*:flex-none">
              {send && <button type="button" onClick={() => setSending(true)} className={btn('secondary', 'lg')}><WhatsappLogo size={20} weight="fill" color="#25D366" aria-hidden="true" />Send bill</button>}
              {freeze && <button type="button" onClick={() => setMode('freeze')} className={btn('secondary', 'lg')}><Snowflake size={20} weight="fill" aria-hidden="true" />Freeze</button>}
              {resume && <button type="button" disabled={unfreeze.isPending} onClick={() => unfreeze.mutate(sub.id)} className={btn('secondary', 'lg')}>{unfreeze.isPending ? <Spinner /> : <Play size={20} weight="fill" aria-hidden="true" />}Resume</button>}
            </div>
          )}
        </div>
      )}
      {toPay && (
        <Sheet open={paying} onClose={() => setPaying(false)} title="Add payment">
          <BillForm key={`${toPay.id}-${toPay.amount_paid}`} bill={toPay} mode="pay" onClose={() => setPaying(false)} onPaid={(id) => { setPaying(false); setPaidId(id) }} />
        </Sheet>
      )}
      {bill && <Sheet open={sending} onClose={() => setSending(false)} title="Send bill"><BillReady billId={bill.id} /></Sheet>}
      {paidSheet}
      <SubSheets sub={sub} resumesOn={resumesOn} mode={mode} onClose={() => setMode(null)} cancel={cancel} />
    </section>
  )
}
