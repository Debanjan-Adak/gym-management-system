import { Row, RowGroup } from '@/components/kit'
import { useState } from 'react'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { Sheet } from '@/components/shared/Sheet'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { actionError, useInitiateRefund, useMemberPayments, useVerifyRefund } from './staff-api'
import { buttonRow, Field } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

const STATUS: Record<string, string> = { SUCCESS: 'Paid', PENDING: 'Pending', FAILED: 'Failed' }
const REFUND: Record<string, string> = { PENDING: 'Waiting for the owner', SUCCESS: 'Refunded', FAILED: 'Refund declined' }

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
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) initiate.mutate({ paymentId: pay.id, amount: n, reason: reason.trim(), key }, { onSuccess: () => { setKey(crypto.randomUUID()); onClose() } })
      }}
    >
      <Field label="Refund amount (₹)" inputMode="decimal" value={amount} error={valid || amount.trim() === '' ? undefined : `Enter an amount up to ${formatINR(left)}.`} onChange={(e) => setAmount(e.target.value)} />
      <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
      <p className="text-base text-muted-foreground">Up to {formatINR(left)}. The owner confirms it before it counts.</p>
      <div className={buttonRow}>
        <button type="submit" disabled={!valid || initiate.isPending} className={btn('primary', 'lg')}>
          {initiate.isPending ? <><Spinner />{initiate.isPaused ? 'Waiting for connection…' : 'Sending…'}</> : 'Request refund'}
        </button>
        <button type="button" onClick={onClose} className={btn('secondary', 'lg')}>Back</button>
      </div>
      {initiate.isError && <p role="alert" className="text-base text-[var(--danger)]">{actionError(initiate.error, "Couldn't request the refund. Try again.")}</p>}
    </form>
  )
}

function VerifyRow({ refundId, amount }: { refundId: string; amount: number }) {
  const verify = useVerifyRefund()
  return (
    <div className="flex flex-col gap-2">
      <p className="text-base">Confirm you refunded {formatINR(amount)}?</p>
      <div className={buttonRow}>
        <button type="button" disabled={verify.isPending} onClick={() => verify.mutate({ id: refundId, success: true, reference: '' })} className={btn('primary', 'sm')}>Confirm refund</button>
        <button type="button" disabled={verify.isPending} onClick={() => verify.mutate({ id: refundId, success: false, reference: '' })} className={btn('secondary', 'sm')}>Decline refund</button>
      </div>
      {verify.isError && <p role="alert" className="text-base text-[var(--danger)]">{actionError(verify.error, "That didn't work. Try again.")}</p>}
    </div>
  )
}

/** One member's payments, with refunds. Staff request a refund; only the owner (canVerify) confirms it. */
export function PaymentsPanel({ memberId, canVerify }: { memberId: string; canVerify: boolean }) {
  const q = useMemberPayments(memberId)
  const paged = usePaged(q.data ?? [], 5)
  if (q.isPending) return <RowGroup title="Payments" loading />
  if (q.isLoadingError) return <p role="alert" className="flex flex-wrap items-center gap-3 text-base">Couldn&apos;t load payments. <button type="button" onClick={() => q.refetch()} className={btn('secondary', 'md')}>Try again</button></p>

  return (
    <div>
      <RowGroup title="Payments" count={paged.total || undefined} empty="No payments yet">
        {paged.rows.map((p) => <PayRow key={p.id} p={p} canVerify={canVerify} />)}
      </RowGroup>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </div>
  )
}

function PayRow({ p, canVerify }: { p: Pay; canVerify: boolean }) {
  const [mode, setMode] = useState<'view' | 'refund' | null>(null)
  const counted = p.refunds.filter((r) => r.status !== 'FAILED').reduce((s, r) => s + Number(r.amount), 0)
  const left = Number(p.amount) - counted
  const when = p.paid_at ?? p.created_at
  const pendingRefunds = canVerify ? p.refunds.filter((r) => r.status === 'PENDING') : []
  const canRefund = p.status === 'SUCCESS' && left > 0
  const method = p.payment_method === 'UPI' ? 'UPI' : p.payment_method.replace('_', ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())
  const status = p.status !== 'SUCCESS' ? { label: STATUS[p.status] ?? p.status, tone: p.status === 'FAILED' ? 'bad' as const : 'warn' as const }
    : p.refunds.some((r) => r.status === 'PENDING') ? { label: 'Refund asked', tone: 'warn' as const }
    : p.refunds.some((r) => r.status === 'SUCCESS') ? { label: 'Refunded', tone: 'neutral' as const }
    : { label: 'Paid', tone: 'good' as const }
  return (
    <>
      <Row
        title={shortDate(when)}
        line={<><span className="money">{formatINR(Number(p.amount))}</span> · {method}</>}
        status={status}
        onClick={() => setMode('view')}
        menu={canRefund ? (
          <RowMenu label="Payment actions">
            {(close) => <MenuItem onClick={() => { close(); setMode('refund') }}>Request refund</MenuItem>}
          </RowMenu>
        ) : undefined}
      />
      {/* The owner's decision is never tucked away. */}
      {pendingRefunds.map((r) => (
        <li key={r.id} className="kit-tone-ink kit-card rounded-[var(--radius-md)] p-4">
          <VerifyRow refundId={r.id} amount={Number(r.amount)} />
        </li>
      ))}
      <Sheet open={mode === 'view'} onClose={() => setMode(null)} title="Payment">
        <div className="flex flex-col gap-4 text-base">
          <p className="money text-4xl font-black tabular-nums">{formatINR(Number(p.amount))}</p>
          <p>{method} · {shortDate(when)}</p>
          {p.provider_reference && <p className="text-muted-foreground [overflow-wrap:anywhere]">Reference {p.provider_reference}</p>}
          {p.refunds.map((r) => (
            <p key={r.id} className="text-muted-foreground"><span className="money font-semibold tabular-nums">{formatINR(Number(r.amount))}</span> · {REFUND[r.status] ?? r.status}{r.reason ? ` · ${r.reason}` : ''}</p>
          ))}
          {canRefund && <button type="button" onClick={() => setMode('refund')} className={btn('secondary', 'lg')}>Request refund</button>}
        </div>
      </Sheet>
      <Sheet open={mode === 'refund'} onClose={() => setMode(null)} title="Refund">
        {mode === 'refund' && <RefundForm pay={p} left={left} onClose={() => setMode(null)} />}
      </Sheet>
    </>
  )
}
