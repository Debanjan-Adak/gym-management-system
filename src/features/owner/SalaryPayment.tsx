import { useState } from 'react'
import { Block } from '@/components/kit'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Field } from '@/components/shared/Field'
import { useUnsaved, Window } from '@/components/shared/Window'
import { btn } from '@/components/shared/styles'
import { Unavailable } from '@/components/shared/Unavailable'
import { Spinner } from '@/components/ui/spinner'
import { shortDate } from '@/lib/short'
import { toast } from '@/lib/toast'
import { todayIst } from './ist'
import { MethodField, methodName, type Method } from './MethodField'
import { exactINR } from './salary'
import { useSalaryPayment, useSalaryWrites } from './salary-api'

/** Inside a Window, so closing it asks first only after a real change. */
function Unsaved({ on }: { on: boolean }) { useUnsaved(on); return null }

/** What is left to pay for the month, the payment once made, and the one action for either. */
export function SalaryPayment({ userId, month, net, loading }: { userId: string; month: string; /** Null without pay rules. */ net: number | null; loading: boolean }) {
  const q = useSalaryPayment(userId, month)
  const { undo } = useSalaryWrites()
  const [paying, setPaying] = useState(false)
  const [asking, setAsking] = useState(false)
  const paid = q.data
  const left = net === null ? null : Math.max(0, Math.round((net - Number(paid?.amount ?? 0)) * 100) / 100)
  if (q.isLoadingError) return <Unavailable error={q.error} onRetry={() => void q.refetch()} />
  return (
    <div className="flex flex-col gap-2">
      <Block tone="money" size="wide" label="Left to pay" loading={loading || q.isPending} figure={left === null ? '–' : exactINR(left)} note={net === null ? 'Pay not set up' : undefined} />
      {paid ? (
        <div className="kit-tone-ink kit-card flex items-center justify-between gap-3 rounded-[var(--radius-md)] p-4">
          <p className="min-w-0 text-base">Paid <span className="money font-bold tabular-nums">{exactINR(Number(paid.amount))}</span> by {methodName(paid.payment_method)}, {shortDate(paid.paid_on)}</p>
          <button type="button" onClick={() => setAsking(true)} className={btn('secondary', 'md')}>Undo</button>
        </div>
      ) : !q.isPending && !!net && net > 0 && <button type="button" onClick={() => setPaying(true)} className={btn('primary', 'cta', 'w-full')}>Mark as paid</button>}
      {paying && net !== null && <PaySheet userId={userId} month={month} amount={net} onClose={() => setPaying(false)} />}
      <ConfirmSheet open={asking} title="Undo this salary payment?" body="It is also removed from Expenses." confirmLabel="Undo payment" danger pending={undo.isPending}
        onClose={() => setAsking(false)}
        onConfirm={() => { if (paid) undo.mutate(paid.id, { onError: () => toast({ tone: 'bad', title: 'Couldn’t undo. Try again.' }) }); setAsking(false) }} />
    </div>
  )
}

function PaySheet({ userId, month, amount, onClose }: { userId: string; month: string; amount: number; onClose: () => void }) {
  const { pay } = useSalaryWrites()
  const [value, setValue] = useState(String(amount))
  const [method, setMethod] = useState<Method>('CASH')
  const [paidOn, setPaidOn] = useState(todayIst())
  const n = Number(value)
  // The database takes whole paise only.
  const valid = value.trim() !== '' && n > 0 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6 && !!paidOn
  const wrong = valid || !paidOn ? undefined : value.trim() === '' ? 'Enter the amount' : n > 0 ? 'Use at most two decimals' : 'Enter an amount above zero'
  return (
    <Window open onClose={onClose} title="Mark as paid" footer={
      <button type="button" disabled={!valid || pay.isPending} className={btn('primary', 'lg')}
        onClick={() => pay.mutate({ userId, month, amount: n, method, paidOn }, { onSuccess: () => { toast({ tone: 'done', title: 'Payment saved' }); onClose() } })}>
        {pay.isPending ? <><Spinner />Saving…</> : 'Save payment'}
      </button>
    }>
      <Unsaved on={value !== String(amount) || method !== 'CASH' || paidOn !== todayIst()} />
      <div className="flex flex-col gap-6">
        <Field label="Amount (₹)" inputMode="decimal" error={wrong} value={value} onChange={(e) => setValue(e.target.value)} />
        <MethodField value={method} onChange={setMethod} />
        <Field label="Date" type="date" value={paidOn} max={todayIst()} onChange={(e) => setPaidOn(e.target.value)} />
        {pay.isError && <p role="alert" className="text-base text-[var(--danger)]">{(pay.error as { code?: string }).code === '23505' ? 'This month is already marked as paid.' : 'Couldn’t save. Try again.'}</p>}
      </div>
    </Window>
  )
}
