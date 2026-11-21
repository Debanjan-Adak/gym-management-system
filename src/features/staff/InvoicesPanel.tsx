import { Printer, Receipt } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Avatar, ListCard, ListItem } from '@/components/shared/ListCard'
import { Select } from '@/components/shared/Select'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatDate, formatINR } from '@/lib/format'
import { KIND_LABEL, METHODS, useMemberInvoices, useRecordInvoicePayment, useVoidInvoice, type BillWithLines } from './billing-api'
import { InvoiceForm } from './InvoiceForm'
import { actionError, type PaymentMethod } from './staff-api'

const field = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-200 ease-[cubic-bezier(0.4,0,0.2,1)] hover:bg-foreground/5 focus:border-foreground'
const btn = 'h-12 rounded-full px-5 text-sm font-semibold disabled:opacity-50'
const small = 'inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'
const dateOf = (d: string) => formatDate(`${d}T00:00:00+05:30`)
const STATUS: Record<string, string> = { DUE: 'Due', PAID: 'Paid', VOID: 'Void' }

function BillActions({ bill, owner, printBase }: { bill: BillWithLines; owner: boolean; printBase: string }) {
  const pay = useRecordInvoicePayment()
  const voidIt = useVoidInvoice()
  const balance = Number(bill.total) - Number(bill.amount_paid)
  const [mode, setMode] = useState<'pay' | 'void' | null>(null)
  const [amount, setAmount] = useState(String(balance))
  const [method, setMethod] = useState<PaymentMethod>('CASH')
  const [reference, setReference] = useState('')
  const [reason, setReason] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const amt = Number(amount)
  const valid = Number.isFinite(amt) && amt > 0 && amt <= balance
  const err = pay.error ?? voidIt.error

  return (
    <div className="flex flex-col gap-2">
      {!mode && (
        <div className="flex flex-wrap gap-2">
          {bill.status === 'DUE' && <button type="button" onClick={() => setMode('pay')} className={small}>Record payment</button>}
          <Link to={`${printBase}/${bill.id}/print`} className={small}><Printer size={16} aria-hidden="true" /> Print</Link>
          {owner && bill.status === 'DUE' && Number(bill.amount_paid) === 0 && <button type="button" onClick={() => setMode('void')} className={small}>Void</button>}
        </div>
      )}
      {mode === 'pay' && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!valid) return
            pay.mutate({ invoiceId: bill.id, amount: amt, method, reference: reference.trim(), key }, { onSuccess: () => { setMode(null); setKey(crypto.randomUUID()) } })
          }}
        >
          <div className="grid grid-cols-2 gap-2">
            <input aria-label="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className={field} />
            <Select aria-label="Payment method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className={field}>
              {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </Select>
          </div>
          <input aria-label="Reference or UTR" placeholder="Reference or UTR (optional)" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} className={field} />
          {!valid && <p role="alert" className="text-sm text-[var(--danger)]">Enter an amount up to {formatINR(balance)}.</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={!valid || pay.isPending} className={`${btn} flex-1 bg-accent text-accent-foreground`}>{pay.isPending ? 'Saving…' : 'Save payment'}</button>
            <button type="button" onClick={() => setMode(null)} className={`${btn} border`}>Back</button>
          </div>
        </form>
      )}
      {mode === 'void' && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            voidIt.mutate({ id: bill.id, reason: reason.trim() }, { onSuccess: () => setMode(null) })
          }}
        >
          <p className="text-sm">Void this bill? A membership started by it is cancelled. This cannot be undone.</p>
          <input aria-label="Reason" placeholder="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} className={field} />
          <div className="flex gap-2">
            <button type="submit" disabled={voidIt.isPending} className={`${btn} flex-1 bg-[var(--danger)] text-black`}>{voidIt.isPending ? 'Voiding…' : 'Void bill'}</button>
            <button type="button" onClick={() => setMode(null)} className={`${btn} border`}>Keep it</button>
          </div>
        </form>
      )}
      {err && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(err, "That didn't work. Try again.")}</p>}
    </div>
  )
}

/** A member's bills, what they still owe, and the desk actions: new bill, record a (part) payment, print, void (owner). */
export function InvoicesPanel({ memberId, owner = false, printBase }: { memberId: string; owner?: boolean; printBase: string }) {
  const bills = useMemberInvoices(memberId)
  const [creating, setCreating] = useState(false)
  const owed = (bills.data ?? []).filter((b) => b.status === 'DUE').reduce((s, b) => s + Number(b.total) - Number(b.amount_paid), 0)

  return (
    <div className="mt-4">
      {creating && <InvoiceForm memberId={memberId} owner={owner} onDone={() => setCreating(false)} />}
      {bills.isPending ? (
        <SkeletonCard className="tile rounded-[var(--radius-lg)]" />
      ) : bills.isError ? (
        <p role="alert" className="text-sm">Couldn&apos;t load bills. <button onClick={() => bills.refetch()} className="underline">Try again</button></p>
      ) : (
        <ListCard
          title="Bills"
          actions={!creating && <button type="button" onClick={() => setCreating(true)} className={small}>New bill</button>}
          tabs={owed > 0 ? <p className="text-sm text-muted-foreground">Left to pay <span className="ml-1 font-dot text-2xl leading-none text-foreground">{formatINR(owed)}</span></p> : undefined}
          empty={bills.data.length === 0 ? 'No bills yet' : undefined}
        >
          {bills.data.map((b) => {
            const balance = Number(b.total) - Number(b.amount_paid)
            const kinds = [...new Set(b.invoice_lines.map((l) => KIND_LABEL[l.line_kind] ?? l.line_kind))].join(', ')
            return (
              <ListItem
                key={b.id}
                avatar={<Avatar><Receipt size={22} /></Avatar>}
                who={b.invoice_number}
                action={STATUS[b.status] ?? b.status}
                target={kinds}
                aside={<span className="font-dot text-2xl leading-none">{formatINR(Number(b.total))}</span>}
                date={b.status === 'DUE' ? `Pay by ${dateOf(b.due_on)}` : dateOf(b.issued_on)}
                content={b.status === 'DUE' && Number(b.amount_paid) > 0 ? `Paid ${formatINR(Number(b.amount_paid))}, left ${formatINR(balance)}` : b.status === 'VOID' ? b.void_reason : null}
              >
                <BillActions key={`${b.status}-${b.amount_paid}`} bill={b} owner={owner} printBase={printBase} />
              </ListItem>
            )
          })}
        </ListCard>
      )}
    </div>
  )
}
