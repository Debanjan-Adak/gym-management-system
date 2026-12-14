import { ListSkeleton } from '@/components/shared/Skeleton'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Select } from '@/components/shared/Select'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { KIND_LABEL, METHODS, useMemberInvoices, useRecordInvoicePayment, useVoidInvoice, type BillWithLines } from './billing-api'
import { InvoiceForm } from './InvoiceForm'
import { sendBill } from './bill-share'
import { actionError, type PaymentMethod } from './staff-api'
import { buttonRow } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'

const field = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground'
const btn = 'h-12 rounded-full px-5 text-sm font-semibold disabled:opacity-50 lg:w-fit'
const dateOf = (d: string) => shortDate(d)
const STATUS: Record<string, string> = { DUE: 'Due', PAID: 'Paid', VOID: 'Void' }

/** The open form for one bill (record a payment, or void it). Opened from the row's menu. */
function BillForm({ bill, mode, onClose }: { bill: BillWithLines; mode: 'pay' | 'void'; onClose: () => void }) {
  const pay = useRecordInvoicePayment()
  const voidIt = useVoidInvoice()
  const balance = Number(bill.total) - Number(bill.amount_paid)
  const [amount, setAmount] = useState(String(balance))
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [reference, setReference] = useState('')
  const [reason, setReason] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const amt = Number(amount)
  const valid = Number.isFinite(amt) && amt > 0 && amt <= balance
  const err = pay.error ?? voidIt.error

  return (
    <OpensHere>
      <div className="flex flex-col gap-2">
        {mode === 'pay' && (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (!valid) return
              pay.mutate({ invoiceId: bill.id, amount: amt, method, reference: reference.trim(), key }, { onSuccess: () => { setKey(crypto.randomUUID()); onClose() } })
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              <input aria-label="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${field} tabular-nums`} />
              <Select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className={field}>
                {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </Select>
            </div>
            <input aria-label="Reference or UTR" placeholder="Reference or UTR (optional)" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} className={field} />
            {!valid && <p role="alert" className="text-sm text-[var(--danger)]">Enter an amount up to {formatINR(balance)}.</p>}
            <div className={buttonRow}>
              <button type="submit" disabled={!valid || pay.isPending} className={`${btn} bg-accent text-accent-foreground`}>{pay.isPending ? <><Spinner />Saving…</> : 'Save payment'}</button>
              <button type="button" onClick={onClose} className={`${btn} border`}>Back</button>
            </div>
          </form>
        )}
        {mode === 'void' && (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              voidIt.mutate({ id: bill.id, reason: reason.trim() }, { onSuccess: onClose })
            }}
          >
            <p className="text-sm">Void this bill? A membership started by it is cancelled. This cannot be undone.</p>
            <input aria-label="Reason" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={field} />
            <div className={buttonRow}>
              <button type="submit" disabled={voidIt.isPending} className={`${btn} bg-[var(--danger)] text-black`}>{voidIt.isPending ? <><Spinner />Voiding…</> : 'Void bill'}</button>
              <button type="button" onClick={onClose} className={`${btn} border`}>Keep it</button>
            </div>
          </form>
        )}
        {err && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(err, "That didn't work. Try again.")}</p>}
      </div>
    </OpensHere>
  )
}

function BillRow({ b, owner, printBase }: { b: BillWithLines; owner: boolean; printBase: string }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<'pay' | 'void' | null>(null)
  const balance = Number(b.total) - Number(b.amount_paid)
  const kinds = [...new Set(b.invoice_lines.map((l) => KIND_LABEL[l.line_kind] ?? l.line_kind))].join(', ')
  const meta = [
    kinds,
    b.status === 'DUE' ? `pay by ${dateOf(b.due_on)}` : dateOf(b.issued_on),
    b.status === 'DUE' && Number(b.amount_paid) > 0 ? `${formatINR(balance)} left` : b.status === 'VOID' ? b.void_reason : null,
  ].filter(Boolean).join(' · ')
  return (
    <CompactRow
      title={b.invoice_number}
      tag={<RowTag tone={b.status === 'PAID' ? 'good' : b.status === 'DUE' ? 'warn' : 'neutral'}>{STATUS[b.status] ?? b.status}</RowTag>}
      meta={meta}
      value={
        <span className="flex items-center gap-1">
          <span className="whitespace-nowrap text-sm font-semibold tabular-nums">{formatINR(Number(b.total))}</span>
          <RowMenu label={`Actions for bill ${b.invoice_number}`}>
            {(close) => (
              <>
                {b.status === 'DUE' && <MenuItem onClick={() => { close(); setMode('pay') }}>Record payment</MenuItem>}
                <MenuItem onClick={() => { close(); void sendBill(b) }}>Send on WhatsApp</MenuItem>
                <MenuItem onClick={() => { close(); navigate(`${printBase}/${b.id}/print`) }}>Print</MenuItem>
                {owner && b.status === 'DUE' && Number(b.amount_paid) === 0 && <MenuItem danger onClick={() => { close(); setMode('void') }}>Void</MenuItem>}
              </>
            )}
          </RowMenu>
        </span>
      }
      below={mode && <BillForm key={`${b.status}-${b.amount_paid}-${mode}`} bill={b} mode={mode} onClose={() => setMode(null)} />}
    />
  )
}

/** A member's bills, what they still owe, and the desk actions: new bill, record a (part) payment, print, void (owner). */
export function InvoicesPanel({ memberId, owner = false, printBase }: { memberId: string; owner?: boolean; printBase: string }) {
  const bills = useMemberInvoices(memberId)
  const [creating, setCreating] = useState(false)
  const owed = (bills.data ?? []).filter((b) => b.status === 'DUE').reduce((s, b) => s + Number(b.total) - Number(b.amount_paid), 0)

  return (
    <div className="mt-4 flex flex-col gap-3">
      {creating && <OpensHere><InvoiceForm memberId={memberId} owner={owner} onDone={() => setCreating(false)} /></OpensHere>}
      {bills.isPending ? (
        <ListSkeleton rows={2} />
      ) : bills.isError ? (
        <p role="alert" className="text-sm">Couldn&apos;t load bills. <button onClick={() => bills.refetch()} className="underline">Try again</button></p>
      ) : (
        <ListCard
          title="Bills"
          subtitle={owed > 0 ? `${formatINR(owed)} left to pay` : undefined}
          actions={!creating && <AddAction label="New bill" text="New bill" onClick={() => setCreating(true)} />}
          empty={bills.data.length === 0 ? 'No bills yet' : undefined}
        >
          {bills.data.map((b) => (
            <BillRow key={b.id} b={b} owner={owner} printBase={printBase} />
          ))}
        </ListCard>
      )}
    </div>
  )
}
