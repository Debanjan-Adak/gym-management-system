import { CurrencyInr } from '@phosphor-icons/react'
import { useState } from 'react'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatAgo, formatDate, formatINR } from '@/lib/format'
import { actionError, useInitiateRefund, useMemberPayments, useVerifyRefund } from './staff-api'

const STATUS: Record<string, string> = { SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' }
const REFUND: Record<string, string> = { PENDING: 'Waiting for the owner', SUCCESS: 'Refunded', FAILED: 'Refund declined' }
const field = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground'
const small = 'h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'

type Pay = NonNullable<ReturnType<typeof useMemberPayments>['data']>[number]

function RefundForm({ pay, left }: { pay: Pay; left: number }) {
  const initiate = useInitiateRefund()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(String(left))
  const [reason, setReason] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const n = Number(amount)
  const valid = amount.trim() !== '' && Number.isFinite(n) && n > 0 && n <= left

  if (!open) return <button type="button" onClick={() => setOpen(true)} className={`${small} w-fit`}>Refund</button>
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) initiate.mutate({ paymentId: pay.id, amount: n, reason: reason.trim(), key }, { onSuccess: () => { setOpen(false); setKey(crypto.randomUUID()) } })
      }}
    >
      <input aria-label="Refund amount in rupees" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${field} font-dot text-xl`} />
      <input aria-label="Reason" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={field} />
      <p className="text-xs text-[var(--text-faint)]">Up to {formatINR(left)}. The owner confirms it before it counts.</p>
      <div className="flex gap-2">
        <button type="submit" disabled={!valid || initiate.isPending} className="h-12 flex-1 rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground disabled:opacity-50">
          {initiate.isPending ? 'Sending…' : 'Request refund'}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="h-12 rounded-full border px-5 text-sm font-medium">Back</button>
      </div>
      {initiate.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(initiate.error, "Couldn't request the refund. Try again.")}</p>}
    </form>
  )
}

function VerifyRow({ refundId, amount }: { refundId: string; amount: number }) {
  const verify = useVerifyRefund()
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm">Confirm you refunded {formatINR(amount)}?</p>
      <div className="flex gap-2">
        <button type="button" disabled={verify.isPending} onClick={() => verify.mutate({ id: refundId, success: true, reference: '' })} className="h-10 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground disabled:opacity-50">Confirm</button>
        <button type="button" disabled={verify.isPending} onClick={() => verify.mutate({ id: refundId, success: false, reference: '' })} className={small}>Decline</button>
      </div>
      {verify.isError && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(verify.error, "That didn't work. Try again.")}</p>}
    </div>
  )
}

/** One member's payments, with refunds. Staff request a refund; only the owner (canVerify) confirms it. */
export function PaymentsPanel({ memberId, canVerify }: { memberId: string; canVerify: boolean }) {
  const q = useMemberPayments(memberId)
  if (q.isPending) return <SkeletonCard className="tile rounded-[var(--radius-lg)]" />
  if (q.isError) return <p role="alert" className="text-sm">Couldn&apos;t load payments. <button onClick={() => q.refetch()} className="underline">Try again</button></p>

  return (
    <ListCard title="Payments" empty={q.data.length === 0 ? 'No payments yet' : undefined}>
      {q.data.map((p) => {
        const counted = p.refunds.filter((r) => r.status !== 'FAILED').reduce((s, r) => s + Number(r.amount), 0)
        const left = Number(p.amount) - counted
        return (
          <ListItem
            key={p.id}
            avatar={<Avatar><CurrencyInr size={22} /></Avatar>}
            who="Paid"
            target={<span className="font-dot text-xl leading-none">{formatINR(Number(p.amount))}</span>}
            aside={<span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">{STATUS[p.status] ?? p.status}</span>}
            date={`${formatDate(p.paid_at ?? p.created_at)} · ${p.payment_method.replace('_', ' ').toLowerCase()}${p.provider_reference ? ` · ${p.provider_reference}` : ''}`}
            ago={formatAgo(p.paid_at ?? p.created_at)}
            content={
              p.refunds.length > 0 ? (
                <ul className="flex flex-col gap-1">
                  {p.refunds.map((r) => (
                    <li key={r.id}><span className="font-medium tabular-nums text-foreground">{formatINR(Number(r.amount))}</span> · {REFUND[r.status] ?? r.status}{r.reason ? ` · ${r.reason}` : ''}</li>
                  ))}
                </ul>
              ) : undefined
            }
          >
            {canVerify && p.refunds.filter((r) => r.status === 'PENDING').map((r) => <VerifyRow key={r.id} refundId={r.id} amount={Number(r.amount)} />)}
            {p.status === 'SUCCESS' && left > 0 && <RefundForm pay={p} left={left} />}
          </ListItem>
        )
      })}
    </ListCard>
  )
}
