import { ListSkeleton } from '@/components/shared/Skeleton'
import { useState } from 'react'
import { Amount, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { formatINR } from '@/lib/format'
import { shortAgo, shortDate } from '@/lib/short'
import { actionError, useInitiateRefund, useMemberPayments, useVerifyRefund } from './staff-api'
import { buttonRow } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'

const STATUS: Record<string, string> = { SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' }
const REFUND: Record<string, string> = { PENDING: 'Waiting for the owner', SUCCESS: 'Refunded', FAILED: 'Refund declined' }
const field = 'h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-5 text-base transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground'
const small = 'h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'

type Pay = NonNullable<ReturnType<typeof useMemberPayments>['data']>[number]

function RefundForm({ pay, left, onClose }: { pay: Pay; left: number; onClose: () => void }) {
  const initiate = useInitiateRefund()
  const [amount, setAmount] = useState(String(left))
  const [reason, setReason] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const n = Number(amount)
  const valid = amount.trim() !== '' && Number.isFinite(n) && n > 0 && n <= left

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) initiate.mutate({ paymentId: pay.id, amount: n, reason: reason.trim(), key }, { onSuccess: () => { setKey(crypto.randomUUID()); onClose() } })
      }}
    >
      <input aria-label="Refund amount in rupees" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${field} tabular-nums`} />
      <input aria-label="Reason" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={field} />
      <p className="text-xs text-[var(--text-faint)]">Up to {formatINR(left)}. The owner confirms it before it counts.</p>
      <div className={buttonRow}>
        <button type="submit" disabled={!valid || initiate.isPending} className="h-12 rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground disabled:opacity-50">
          {initiate.isPending ? <><Spinner />Sending…</> : 'Request refund'}
        </button>
        <button type="button" onClick={onClose} className="h-12 rounded-full border px-5 text-sm font-medium">Back</button>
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
      <div className={buttonRow}>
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
  if (q.isPending) return <ListSkeleton rows={3} />
  if (q.isError) return <p role="alert" className="text-sm">Couldn&apos;t load payments. <button onClick={() => q.refetch()} className="underline">Try again</button></p>

  return (
    <ListCard title="Payments" empty={q.data.length === 0 ? 'No payments yet' : undefined}>
      {q.data.map((p) => <PayRow key={p.id} p={p} canVerify={canVerify} />)}
    </ListCard>
  )
}

function PayRow({ p, canVerify }: { p: Pay; canVerify: boolean }) {
  const [refunding, setRefunding] = useState(false)
  const counted = p.refunds.filter((r) => r.status !== 'FAILED').reduce((s, r) => s + Number(r.amount), 0)
  const left = Number(p.amount) - counted
  const when = p.paid_at ?? p.created_at
  const pendingRefunds = canVerify ? p.refunds.filter((r) => r.status === 'PENDING') : []
  const canRefund = p.status === 'SUCCESS' && left > 0
  return (
    <CompactRow
      title={p.payment_method.replace('_', ' ').replace(/^./, (c) => c.toUpperCase())}
      tag={p.status === 'SUCCESS' ? undefined : <RowTag tone={p.status === 'FAILED' ? 'warn' : 'neutral'}>{STATUS[p.status] ?? p.status}</RowTag>}
      meta={[shortDate(when), shortAgo(when), p.provider_reference].filter(Boolean).join(' · ')}
      value={
        <span className="flex items-center gap-1">
          <Amount value={formatINR(Number(p.amount))} />
          {canRefund && (
            <RowMenu label="Payment actions">
              {(close) => <MenuItem onClick={() => { close(); setRefunding(true) }}>Request refund</MenuItem>}
            </RowMenu>
          )}
        </span>
      }
      below={
        (p.refunds.length > 0 || refunding) && (
          <>
            {p.refunds.map((r) => (
              <p key={r.id} className="text-xs text-muted-foreground"><span className="font-medium tabular-nums text-foreground">{formatINR(Number(r.amount))}</span> · {REFUND[r.status] ?? r.status}{r.reason ? ` · ${r.reason}` : ''}</p>
            ))}
            {pendingRefunds.map((r) => <VerifyRow key={r.id} refundId={r.id} amount={Number(r.amount)} />)}
            {refunding && <OpensHere title="Refund" onClose={() => setRefunding(false)}><RefundForm pay={p} left={left} onClose={() => setRefunding(false)} /></OpensHere>}
          </>
        )
      }
    />
  )
}
