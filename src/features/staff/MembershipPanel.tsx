import { IdentificationCard } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatDate, formatINR } from '@/lib/format'
import {
  actionError, useActivePlans, useCancelSubscription, useFreeze, useMemberSubscriptions, useOpenFreezes, useSellMembership, useUnfreeze,
  type PaymentMethod,
} from './staff-api'
import { Select } from '@/components/shared/Select'

const STATUS: Record<string, string> = {
  ACTIVE: 'Active', FROZEN: 'Frozen', SCHEDULED: 'Starts soon', PENDING_PAYMENT: 'Awaiting payment', EXPIRED: 'Expired', CANCELLED: 'Cancelled',
}
const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Cash' }, { value: 'UPI', label: 'UPI' }, { value: 'CARD', label: 'Card' },
  { value: 'BANK_TRANSFER', label: 'Bank transfer' }, { value: 'OTHER', label: 'Other' },
]
const field = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground'
const btn = 'h-12 rounded-full px-5 text-sm font-semibold disabled:opacity-50'
const small = 'h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'

const todayIst = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const dateOf = (d: string) => formatDate(`${d}T00:00:00+05:30`)

/** Sell a new membership or renew one. A renewal starts the day after the member's current plan ends. */
function SellForm({ memberId, plansHref }: { memberId: string; plansHref?: string }) {
  const plans = useActivePlans()
  const sell = useSellMembership()
  const [planId, setPlanId] = useState('')
  const [discount, setDiscount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID()) // one key per form fill, so a double tap cannot charge twice
  const [done, setDone] = useState(false)

  const plan = plans.data?.find((p) => p.id === planId)
  const off = discount.trim() === '' ? 0 : Number(discount)
  const validOff = Number.isFinite(off) && off >= 0 && (!plan || off <= Number(plan.price))
  const total = plan ? Number(plan.price) - (validOff ? off : 0) : 0

  return (
    <form
      className="mb-4 flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!plan || !validOff) return
        sell.mutate(
          { memberId, planId, startDate: null, discount: off, method, reference: reference.trim(), notes: notes.trim(), key },
          { onSuccess: () => { setDone(true); setPlanId(''); setDiscount(''); setReference(''); setNotes(''); setKey(crypto.randomUUID()) } },
        )
      }}
    >
      <h2 className="text-lg font-extrabold leading-none">Sell or renew</h2>
      <p className="text-sm text-muted-foreground">Records the payment and starts the membership. A renewal starts the day after the current plan ends.</p>
      {plans.data && plans.data.length === 0 && (
        <p className="text-sm text-muted-foreground">
          There are no active plans to sell yet.{' '}
          {plansHref ? <Link to={plansHref} className="font-semibold text-foreground underline">Add a plan</Link> : 'The owner adds plans.'}
        </p>
      )}
      <Select aria-label="Plan" value={planId} onChange={(e) => { setPlanId(e.target.value); setDone(false) }} className={field}>
        <option value="">Choose a plan</option>
        {(plans.data ?? []).map((p) => (
          <option key={p.id} value={p.id}>{p.name} · {p.duration_days} days · {formatINR(Number(p.price))}</option>
        ))}
      </Select>
      <div className="grid grid-cols-2 gap-2">
        <input aria-label="Discount in rupees" placeholder="Discount (INR)" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} className={field} />
        <Select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className={field}>
          {METHODS.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </Select>
      </div>
      <input aria-label="Reference or UTR" placeholder="Reference or UTR (optional)" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} className={field} />
      <input aria-label="Note" placeholder="Note (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className={field} />
      {!validOff && <p role="alert" className="text-sm text-[var(--danger)]">The discount cannot be more than the plan price.</p>}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">To collect <span className="ml-1 font-dot text-2xl leading-none text-foreground">{plan ? formatINR(total) : 'n/a'}</span></p>
        <button type="submit" disabled={!plan || !validOff || sell.isPending} className={`${btn} bg-accent text-accent-foreground`}>
          {sell.isPending ? 'Saving…' : 'Record payment'}
        </button>
      </div>
      {sell.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(sell.error, "Couldn't save the sale. Try again.")}</p>}
      {done && !sell.isPending && <p role="status" className="text-sm text-[var(--success)]">Saved. The member has been notified.</p>}
    </form>
  )
}

type Sub = NonNullable<ReturnType<typeof useMemberSubscriptions>['data']>[number]

function SubActions({ sub, resumesOn }: { sub: Sub; resumesOn?: string }) {
  const freeze = useFreeze()
  const unfreeze = useUnfreeze()
  const cancel = useCancelSubscription()
  const [mode, setMode] = useState<'freeze' | 'cancel' | null>(null)
  const [days, setDays] = useState('7')
  const [reason, setReason] = useState('')
  const err = freeze.error ?? unfreeze.error ?? cancel.error

  if (sub.status === 'EXPIRED' || sub.status === 'CANCELLED') return null
  return (
    <div className="flex flex-col gap-2">
      {sub.status === 'FROZEN' && resumesOn && <p className="text-sm text-muted-foreground">Frozen, resumes on {dateOf(resumesOn)}</p>}
      {!mode && (
        <div className="flex flex-wrap gap-2">
          {sub.status === 'ACTIVE' && <button type="button" onClick={() => setMode('freeze')} className={small}>Freeze</button>}
          {sub.status === 'FROZEN' && (
            <button type="button" disabled={unfreeze.isPending} onClick={() => unfreeze.mutate(sub.id)} className={small}>{unfreeze.isPending ? 'Resuming…' : 'Resume now'}</button>
          )}
          <button type="button" onClick={() => setMode('cancel')} className={small}>Cancel membership</button>
        </div>
      )}
      {mode === 'freeze' && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            freeze.mutate({ id: sub.id, resumeOn: addDays(todayIst(), Number(days)), reason: reason.trim() }, { onSuccess: () => setMode(null) })
          }}
        >
          <Select aria-label="Freeze length" value={days} onChange={(e) => setDays(e.target.value)} className={field}>
            {[3, 7, 10, 14, 21, 30].map((d) => (
              <option key={d} value={d}>{d} days (resumes {dateOf(addDays(todayIst(), d))})</option>
            ))}
          </Select>
          <input aria-label="Reason" placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={field} />
          <div className="flex gap-2">
            <button type="submit" disabled={freeze.isPending} className={`${btn} flex-1 bg-accent text-accent-foreground`}>{freeze.isPending ? 'Freezing…' : 'Freeze'}</button>
            <button type="button" onClick={() => setMode(null)} className={`${btn} border`}>Back</button>
          </div>
        </form>
      )}
      {mode === 'cancel' && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            cancel.mutate({ id: sub.id, reason: reason.trim() }, { onSuccess: () => setMode(null) })
          }}
        >
          <p className="text-sm">Cancel this membership? This cannot be undone.</p>
          <input aria-label="Reason" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={field} />
          <div className="flex gap-2">
            <button type="submit" disabled={cancel.isPending} className={`${btn} flex-1 bg-[var(--danger)] text-black`}>{cancel.isPending ? 'Cancelling…' : 'Cancel membership'}</button>
            <button type="button" onClick={() => setMode(null)} className={`${btn} border`}>Keep it</button>
          </div>
        </form>
      )}
      {err && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(err, "That didn't work. Try again.")}</p>}
    </div>
  )
}

/** Everything staff do about one member's membership: sell or renew, freeze, resume, cancel. */
export function MembershipPanel({ memberId, plansHref }: { memberId: string; plansHref?: string }) {
  const subs = useMemberSubscriptions(memberId)
  const frozenIds = (subs.data ?? []).filter((s) => s.status === 'FROZEN').map((s) => s.id)
  const freezes = useOpenFreezes(frozenIds)

  return (
    <>
      <SellForm memberId={memberId} plansHref={plansHref} />
      {subs.isPending ? (
        <SkeletonCard className="tile rounded-[var(--radius-lg)]" />
      ) : subs.isError ? (
        <p role="alert" className="text-sm">Couldn&apos;t load memberships. <button onClick={() => subs.refetch()} className="underline">Try again</button></p>
      ) : (
        <ListCard title="Memberships" empty={subs.data.length === 0 ? 'No memberships yet' : undefined}>
          {subs.data.map((s) => (
            <ListItem
              key={s.id}
              avatar={<Avatar><IdentificationCard size={22} /></Avatar>}
              who={s.plan_name_snapshot}
              action={STATUS[s.status] ?? s.status}
              aside={<span className="font-dot text-2xl leading-none">{formatINR(Number(s.final_amount ?? 0))}</span>}
              date={`${dateOf(s.start_date)} to ${dateOf(s.end_date)}`}
              content={s.notes}
            >
              <SubActions sub={s} resumesOn={freezes.data?.get(s.id)?.scheduled_resume_on} />
            </ListItem>
          ))}
        </ListCard>
      )}
    </>
  )
}
