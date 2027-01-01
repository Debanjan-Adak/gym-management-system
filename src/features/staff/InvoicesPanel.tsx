import { Plus } from '@phosphor-icons/react'
import { Row, RowGroup } from '@/components/kit'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { OpensHere } from '@/components/shared/OpensHere'
import { Sheet } from '@/components/shared/Sheet'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Select } from '@/components/shared/Select'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { METHODS, hasRecentSamePayment, useMemberInvoices, useRecordInvoicePayment, useReopenInvoice, useUpdateInvoiceDetails, useVoidInvoice, type BillWithLines } from './billing-api'
import { DateInput } from '@/components/shared/DateInput'
import { openNewBill } from './windows'
import { BillReady, SendBillButton } from './BillSend'
import { BillPreview } from './BillPreview'
import { billState, isPartPaid, leftWords } from './bill-lines'
import type { PaymentMethod } from './staff-api'
import { billError } from './renewal'
import { buttonRow, Field } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { btn as btnCls } from '@/components/shared/styles'

const field = 'h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-[var(--dur-fast)] ease-[var(--ease-in-out)] hover:bg-foreground/5 focus:border-foreground'
const dateOf = (d: string) => shortDate(d)

/** The open form for one bill (record a payment, or void it). Opened from the row's menu. */
export type BillMode = 'pay' | 'void' | 'edit' | 'reopen'
export function BillForm({ bill, mode, onClose, onPaid }: { bill: BillWithLines; mode: BillMode; onClose: () => void; /** A payment was saved: shows the result step instead of closing. */ onPaid?: (billId: string) => void }) {
  const pay = useRecordInvoicePayment()
  const voidIt = useVoidInvoice()
  const reopen = useReopenInvoice()
  const edit = useUpdateInvoiceDetails()
  const [dueOn, setDueOn] = useState(bill.due_on)
  const [notes, setNotes] = useState(bill.notes ?? '')
  const balance = Number(bill.total) - Number(bill.amount_paid)
  const [amount, setAmount] = useState(String(balance))
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [reference, setReference] = useState('')
  const [reason, setReason] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [dupWarn, setDupWarn] = useState(false)
  const [checking, setChecking] = useState(false)
  const checkingRef = useRef(false)
  const amt = Number(amount)
  const valid = Number.isFinite(amt) && amt > 0 && amt <= balance
  const err = pay.error ?? voidIt.error ?? reopen.error ?? edit.error

  return (
    <OpensHere>
      <div className="flex flex-col gap-2">
        {mode === 'pay' && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (!valid || checkingRef.current) return
              // Not mutate's own onSuccess: the refreshed bill can remount this form first, and that drops it. A failure shows below.
              const save = () => void pay.mutateAsync({ invoiceId: bill.id, amount: amt, method, reference: reference.trim(), key })
                .then(() => { setKey(crypto.randomUUID()); if (onPaid) onPaid(bill.id); else onClose() }, () => {})
              if (dupWarn) return save() // staff saw the warning and confirmed
              checkingRef.current = true
              setChecking(true)
              hasRecentSamePayment(bill.id, amt, method)
                .catch(() => false)
                .then((dup) => (dup ? setDupWarn(true) : save()))
                .finally(() => { checkingRef.current = false; setChecking(false) })
            }}
          >
            <div className="grid grid-cols-2 gap-4">
              <Field label="Amount" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setDupWarn(false) }} />
              <label className="flex flex-col gap-2 text-sm">
                Payment method
                <Select value={method} onChange={(e) => { setMethod(e.target.value as PaymentMethod); setDupWarn(false) }} className={field}>
                  {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </Select>
              </label>
            </div>
            <Field label="Reference or UTR (optional)" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />
            {!valid && <p role="alert" className="text-base text-[var(--danger)]">Enter an amount up to {formatINR(balance)}.</p>}
            {dupWarn && <p role="alert" className="text-base text-[var(--danger)]">A payment of {formatINR(amt)} by the same method was recorded on this bill in the last 10 minutes. Save again only if this is a separate payment.</p>}
            <div className={buttonRow}>
              <button type="submit" disabled={!valid || pay.isPending || checking} className={btnCls('primary', 'lg', 'lg:w-fit')}>{pay.isPending || checking ? <><Spinner />{pay.isPaused ? 'Waiting for connection…' : 'Saving…'}</> : dupWarn ? 'Save anyway' : 'Save payment'}</button>
              <button type="button" onClick={onClose} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Back</button>
            </div>
          </form>
        )}
        {mode === 'void' && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              voidIt.mutate({ id: bill.id, reason: reason.trim() }, { onSuccess: onClose })
            }}
          >
            <p className="text-base">Void this bill? The plan it started is cancelled. You can reopen the bill later.</p>
            <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
            <div className={buttonRow}>
              <button type="submit" disabled={voidIt.isPending} className={btnCls('dangerSolid', 'lg', 'lg:w-fit')}>{voidIt.isPending ? <><Spinner />Voiding…</> : 'Void bill'}</button>
              <button type="button" onClick={onClose} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Keep it</button>
            </div>
          </form>
        )}
        {mode === 'reopen' && (
          <div className="flex flex-col gap-2">
            <p className="text-base">Reopen this bill? It goes back to due, and a plan the void cancelled comes back.</p>
            <div className={buttonRow}>
              <button type="button" disabled={reopen.isPending} onClick={() => reopen.mutate(bill.id, { onSuccess: onClose })} className={btnCls('primary', 'lg', 'lg:w-fit')}>{reopen.isPending ? <><Spinner />Reopening…</> : 'Reopen bill'}</button>
              <button type="button" onClick={onClose} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Back</button>
            </div>
          </div>
        )}
        {mode === 'edit' && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => { e.preventDefault(); edit.mutate({ id: bill.id, dueOn, notes: notes.trim() }, { onSuccess: onClose }) }}
          >
            <label className="flex flex-col gap-2 text-sm text-muted-foreground">
              Pay by
              <DateInput value={dueOn} min={bill.issued_on} onChange={(e) => setDueOn(e.target.value)} className={`${field} text-foreground`} />
            </label>
            <label className="flex flex-col gap-2 text-sm text-muted-foreground">
              Note (optional)
              <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} className={`${field} text-foreground`} />
            </label>
            <div className={buttonRow}>
              <button type="submit" disabled={!dueOn || edit.isPending} className={btnCls('primary', 'lg', 'lg:w-fit')}>{edit.isPending ? <><Spinner />{edit.isPaused ? 'Waiting for connection…' : 'Saving…'}</> : 'Save changes'}</button>
              <button type="button" onClick={onClose} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Back</button>
            </div>
          </form>
        )}
        {err && <p role="alert" className="text-base text-[var(--danger)]">{billError(err, "That didn't work. Try again.")}</p>}
      </div>
    </OpensHere>
  )
}

const MODE_TITLE: Record<BillMode, string> = { pay: 'Record payment', void: 'Void bill', edit: 'Edit bill', reopen: 'Reopen bill' }

function BillRow({ b, owner, printBase }: { b: BillWithLines; owner: boolean; printBase: string }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<BillMode | 'view' | 'send' | null>(null)
  const [paidId, setPaidId] = useState<string | null>(null)
  const status = { label: billState(b), tone: b.status === 'PAID' ? 'good' as const : b.status === 'DUE' ? 'warn' as const : 'neutral' as const }
  const canVoid = owner && b.status === 'DUE' && Number(b.amount_paid) === 0
  const print = () => navigate(`${printBase}/${b.id}/print`)
  return (
    <>
      <Row
        title={b.invoice_number}
        line={<><span className={b.status === 'DUE' ? 'text-destructive' : 'money'}>{isPartPaid(b) ? leftWords(b) : formatINR(b.status === 'DUE' ? Number(b.total) - Number(b.amount_paid) : Number(b.total))}</span> · {b.status === 'DUE' ? dateOf(b.due_on) : dateOf(b.issued_on)}</>}
        status={status}
        onClick={() => setMode('view')}
        menu={
          <RowMenu label={`Actions for bill ${b.invoice_number}`}>
            {(close) => (
              <>
                {b.status === 'DUE' && <MenuItem onClick={() => { close(); setMode('pay') }}>Record payment</MenuItem>}
                {b.status !== 'VOID' && <MenuItem onClick={() => { close(); setMode('send') }}>Send bill</MenuItem>}
                <MenuItem onClick={() => { close(); print() }}>Print</MenuItem>
                {canVoid && <MenuItem danger onClick={() => { close(); setMode('void') }}>Void</MenuItem>}
              </>
            )}
          </RowMenu>
        }
      />
      <Sheet open={mode === 'view'} onClose={() => setMode(null)} title={`Bill ${b.invoice_number}`}>
        <div className="flex flex-col gap-4 text-base">
          <BillPreview bill={b} />
          {b.status === 'VOID' && b.void_reason && <p className="text-muted-foreground">Voided: {b.void_reason}</p>}
          {b.status === 'DUE' && <button type="button" onClick={() => setMode('pay')} className={btnCls('primary', 'lg')}>Record payment</button>}
          <div className={buttonRow}>
            {b.status !== 'VOID' && <SendBillButton bill={b} look={b.status === 'DUE' ? 'secondary' : 'primary'} />}
            <button type="button" onClick={print} className={btnCls('secondary', 'lg')}>Print</button>
          </div>
          {canVoid && <button type="button" onClick={() => setMode('void')} className={btnCls('danger', 'lg')}>Void bill</button>}
        </div>
      </Sheet>
      {mode === 'send' && (
        <Sheet open onClose={() => setMode(null)} title="Send bill"><BillReady billId={b.id} /></Sheet>
      )}
      {paidId && (
        <Sheet open onClose={() => setPaidId(null)} title="Payment saved"><BillReady billId={paidId} /></Sheet>
      )}
      {mode && mode !== 'view' && mode !== 'send' && (
        <Sheet open onClose={() => setMode(null)} title={MODE_TITLE[mode]}>
          <BillForm key={`${b.status}-${b.amount_paid}-${mode}`} bill={b} mode={mode} onClose={() => setMode(null)} onPaid={(id) => { setMode(null); setPaidId(id) }} />
        </Sheet>
      )}
    </>
  )
}

/** A member's bills, what they still owe, and the desk actions: new bill, record a (part) payment, print, void (owner). */
export function InvoicesPanel({ memberId, owner = false, printBase }: { memberId: string; owner?: boolean; printBase: string }) {
  const bills = useMemberInvoices(memberId)
  const owed = (bills.data ?? []).filter((b) => b.status === 'DUE').reduce((s, b) => s + Number(b.total) - Number(b.amount_paid), 0)

  return (
    <div className="flex flex-col gap-3">
      {bills.isPending ? (
        <RowGroup title="Bills" loading skeletonRows={2} />
      ) : bills.isLoadingError ? (
        <p role="alert" className="flex flex-wrap items-center gap-3 text-base">Couldn&apos;t load bills. <button type="button" onClick={() => bills.refetch()} className={btnCls('secondary', 'md')}>Try again</button></p>
      ) : (
        <>
        {owed > 0 && <p className="text-base font-bold text-destructive">{formatINR(owed)} due</p>}
        <RowGroup
          title="Bills"
          action={{ label: 'New bill', Icon: Plus, onClick: () => openNewBill(memberId) }}
          empty="No bills yet"
        >
          {bills.data.map((b) => (
            <BillRow key={b.id} b={b} owner={owner} printBase={printBase} />
          ))}
        </RowGroup>
        </>
      )}
    </div>
  )
}
