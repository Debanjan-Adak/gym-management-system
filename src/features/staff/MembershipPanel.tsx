import { ListSkeleton } from '@/components/shared/Skeleton'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Link } from 'react-router'
import { Avatar, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { PlanKindIcon } from '@/components/shared/PlanKindIcon'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { toast } from '@/lib/toast'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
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

const todayIst = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const dateOf = (d: string) => shortDate(d)

/** Sell a new membership or renew one. A renewal starts the day after the member's current plan ends. */
function SellForm({ memberId, plansHref, onClose }: { memberId: string; plansHref?: string; onClose: () => void }) {
  const plans = useActivePlans()
  const sell = useSellMembership()
  const [planId, setPlanId] = useState('')
  const [discount, setDiscount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID()) // one key per form fill, so a double tap cannot charge twice

  const plan = plans.data?.find((p) => p.id === planId)
  const off = discount.trim() === '' ? 0 : Number(discount)
  const validOff = Number.isFinite(off) && off >= 0 && (!plan || off <= Number(plan.price))
  const total = plan ? Number(plan.price) - (validOff ? off : 0) : 0

  return (
    <form
      className="flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (!plan || !validOff) return
        sell.mutate(
          { memberId, planId, startDate: null, discount: off, method, reference: reference.trim(), notes: notes.trim(), key },
          { onSuccess: () => { setPlanId(''); setDiscount(''); setReference(''); setNotes(''); setKey(crypto.randomUUID()); toast({ tone: 'info', title: 'Saved', body: 'The member has been notified.' }); onClose() } },
        )
      }}
    >
      <p className="text-sm text-muted-foreground">Records the payment and starts the membership. A renewal starts the day after the current plan ends.</p>
      {plans.data && plans.data.length === 0 && (
        <p className="text-sm text-muted-foreground">
          There are no active plans to sell yet.{' '}
          {plansHref ? <Link to={plansHref} className="font-semibold text-foreground underline">Add a plan</Link> : 'The owner adds plans.'}
        </p>
      )}
      <Select aria-label="Plan" value={planId} onChange={(e) => setPlanId(e.target.value)} className={field}>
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
      <p className="text-sm text-muted-foreground">To collect <span className="ml-1 font-semibold text-foreground tabular-nums">{plan ? formatINR(total) : '–'}</span></p>
      <div className="flex gap-2">
        <button type="submit" disabled={!plan || !validOff || sell.isPending} className={`${btn} bg-accent text-accent-foreground`}>
          {sell.isPending ? 'Saving…' : 'Record payment'}
        </button>
        <button type="button" onClick={onClose} className="h-12 rounded-full border px-5 text-sm font-medium hover:bg-foreground/10">Cancel</button>
      </div>
      {sell.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(sell.error, "Couldn't save the sale. Try again.")}</p>}
    </form>
  )
}

type Sub = NonNullable<ReturnType<typeof useMemberSubscriptions>['data']>[number]

const KIND: Record<string, string> = { GYM: 'Gym', YOGA: 'Yoga', GYM_YOGA: 'Gym + Yoga' }

/** Free yoga classes on a gym plan: shown with − and + for the owner or front desk. */
function YogaClasses({ sub }: { sub: Sub }) {
  const qc = useQueryClient()
  const adjust = useMutation({
    mutationFn: async (delta: number) => {
      const { error } = await supabase.rpc('staff_adjust_yoga_classes', { p_member: sub.member_user_id, p_delta: delta })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['staff', 'subscriptions'] }),
  })
  const btn = 'grid size-11 place-items-center rounded-full border text-lg font-semibold hover:bg-foreground/10 disabled:opacity-40'
  return (
    <div className="flex items-center gap-3">
      <span className="min-w-0 flex-1 text-sm">Free yoga classes left: <span className="font-semibold tabular-nums">{sub.yoga_classes_left}</span></span>
      <button type="button" aria-label="Remove a yoga class" disabled={adjust.isPending || sub.yoga_classes_left <= 0} onClick={() => adjust.mutate(-1)} className={btn}>−</button>
      <button type="button" aria-label="Add a yoga class" disabled={adjust.isPending} onClick={() => adjust.mutate(1)} className={btn}>+</button>
      {adjust.isError && <span role="alert" className="text-sm text-[var(--danger)]">Couldn’t change</span>}
    </div>
  )
}

function SubRow({ sub, resumesOn }: { sub: Sub; resumesOn?: string }) {
  const freeze = useFreeze()
  const unfreeze = useUnfreeze()
  const cancel = useCancelSubscription()
  const [mode, setMode] = useState<'freeze' | 'cancel' | null>(null)
  const [days, setDays] = useState('7')
  const [reason, setReason] = useState('')
  const err = freeze.error ?? unfreeze.error ?? cancel.error
  const live = sub.status !== 'EXPIRED' && sub.status !== 'CANCELLED'
  const meta = [KIND[sub.plan_kind] ?? sub.plan_kind, `${dateOf(sub.start_date)} to ${dateOf(sub.end_date)}`, sub.status === 'FROZEN' && resumesOn ? `resumes ${dateOf(resumesOn)}` : null, sub.notes].filter(Boolean).join(' · ')

  return (
    <CompactRow
      avatar={<Avatar><PlanKindIcon kind={sub.plan_kind} size={18} /></Avatar>}
      title={sub.plan_name_snapshot}
      tag={<RowTag tone={sub.status === 'ACTIVE' ? 'good' : sub.status === 'EXPIRED' || sub.status === 'CANCELLED' ? 'neutral' : 'warn'}>{STATUS[sub.status] ?? sub.status}</RowTag>}
      meta={meta}
      value={
        <span className="flex items-center gap-1">
          <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{formatINR(Number(sub.final_amount ?? 0))}</span>
          {live && (
            <RowMenu label={`Actions for ${sub.plan_name_snapshot}`}>
              {(close) => (
                <>
                  {sub.status === 'ACTIVE' && <MenuItem onClick={() => { close(); setMode('freeze') }}>Freeze</MenuItem>}
                  {sub.status === 'FROZEN' && <MenuItem disabled={unfreeze.isPending} onClick={() => { close(); unfreeze.mutate(sub.id) }}>Resume now</MenuItem>}
                  <MenuItem danger onClick={() => { close(); setMode('cancel') }}>Cancel membership</MenuItem>
                </>
              )}
            </RowMenu>
          )}
        </span>
      }
      below={
        (mode || err || (sub.status === 'ACTIVE' && sub.plan_kind === 'GYM')) && (
          <>
            {sub.status === 'ACTIVE' && sub.plan_kind === 'GYM' && <YogaClasses sub={sub} />}
            {mode === 'freeze' && (
              <OpensHere>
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
              </OpensHere>
            )}
            {mode === 'cancel' && (
              <OpensHere>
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
              </OpensHere>
            )}
            {err && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(err, "That didn't work. Try again.")}</p>}
          </>
        )
      }
    />
  )
}

/** Everything staff do about one member's membership: sell or renew, freeze, resume, cancel. */
export function MembershipPanel({ memberId, plansHref }: { memberId: string; plansHref?: string }) {
  const subs = useMemberSubscriptions(memberId)
  const frozenIds = (subs.data ?? []).filter((s) => s.status === 'FROZEN').map((s) => s.id)
  const freezes = useOpenFreezes(frozenIds)

  const [selling, setSelling] = useState(false)

  return (
    <div className="mb-4 flex flex-col gap-3">
      {selling && <OpensHere><SellForm memberId={memberId} plansHref={plansHref} onClose={() => setSelling(false)} /></OpensHere>}
      {subs.isPending ? (
        <ListSkeleton rows={2} />
      ) : subs.isError ? (
        <p role="alert" className="text-sm">Couldn&apos;t load memberships. <button onClick={() => subs.refetch()} className="underline">Try again</button></p>
      ) : (
        <ListCard
          title="Memberships"
          actions={!selling && <AddAction label="Sell or renew a membership" text="Sell or renew" onClick={() => setSelling(true)} />}
          empty={subs.data.length === 0 ? 'No memberships yet' : undefined}
        >
          {subs.data.map((s) => (
            <SubRow key={s.id} sub={s} resumesOn={freezes.data?.get(s.id)?.scheduled_resume_on} />
          ))}
        </ListCard>
      )}
    </div>
  )
}
