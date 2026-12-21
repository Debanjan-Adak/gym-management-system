import { ListSkeleton } from '@/components/shared/Skeleton'
import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Amount, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { OpensHere } from '@/components/shared/OpensHere'
import { MenuItem, RowMenu } from '@/components/shared/RowMenu'
import { Select } from '@/components/shared/Select'
import { formatINR } from '@/lib/format'
import { shortDate } from '@/lib/short'
import { KIND_LABEL, METHODS, hasRecentSamePayment, useMemberInvoices, useRecordInvoicePayment, useReopenInvoice, useUpdateInvoiceDetails, useVoidInvoice, type BillWithLines } from './billing-api'
import { DateInput } from '@/components/shared/DateInput'
import { newBillPath } from './NewBillFlow'
import { sendBill } from './bill-share'
import { actionError, type PaymentMethod } from './staff-api'
import { buttonRow, Field } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { btn as btnCls } from '@/components/shared/styles'

const field = 'h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-4 text-base transition-[border-color,background-color] duration-[var(--dur-fast)] ease-[var(--ease-in-out)] hover:bg-foreground/5 focus:border-foreground'
const dateOf = (d: string) => shortDate(d)
const STATUS: Record<string, string> = { DUE: 'Due', PAID: 'Paid', VOID: 'Void' }

/** The open form for one bill (record a payment, or void it). Opened from the row's menu. */
export type BillMode = 'pay' | 'void' | 'edit' | 'reopen'
export function BillForm({ bill, mode, onClose }: { bill: BillWithLines; mode: BillMode; onClose: () => void }) {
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
              const save = () => pay.mutate({ invoiceId: bill.id, amount: amt, method, reference: reference.trim(), key }, { onSuccess: () => { setKey(crypto.randomUUID()); onClose() } })
              if (dupWarn) return save() // staff saw the warning and confirmed
              checkingRef.current = true
              setChecking(true)
              hasRecentSamePayment(bill.id, amt, method)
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
            {!valid && <p role="alert" className="text-sm text-[var(--danger)]">Enter an amount up to {formatINR(balance)}.</p>}
            {dupWarn && <p role="alert" className="text-sm text-[var(--danger)]">A payment of {formatINR(amt)} by the same method was recorded on this bill in the last 10 minutes. Save again only if this is a separate payment.</p>}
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
            <p className="text-sm">Void this bill? A membership started by it is cancelled. The bill keeps its number, and you can reopen it later.</p>
            <Field label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
            <div className={buttonRow}>
              <button type="submit" disabled={voidIt.isPending} className={btnCls('dangerSolid', 'lg', 'lg:w-fit')}>{voidIt.isPending ? <><Spinner />Voiding…</> : 'Void bill'}</button>
              <button type="button" onClick={onClose} className={btnCls('secondary', 'lg', 'lg:w-fit')}>Keep it</button>
            </div>
          </form>
        )}
        {mode === 'reopen' && (
          <div className="flex flex-col gap-2">
            <p className="text-sm">Reopen this bill? It goes back to due, and a membership the void cancelled comes back.</p>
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
        {err && <p role="alert" className="text-sm text-[var(--danger)]">{actionError(err, "That didn't work. Try again.")}</p>}
      </div>
    </OpensHere>
  )
}

function BillRow({ b, owner, printBase }: { b: BillWithLines; owner: boolean; printBase: string }) {
  const navigate = useNavigate()
  const [mode, setMode] = useState<BillMode | null>(null)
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
          <Amount value={formatINR(Number(b.total))} />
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
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const owed = (bills.data ?? []).filter((b) => b.status === 'DUE').reduce((s, b) => s + Number(b.total) - Number(b.amount_paid), 0)

  return (
    <div className="mt-4 flex flex-col gap-3">
      {bills.isPending ? (
        <ListSkeleton rows={2} />
      ) : bills.isError ? (
        <p role="alert" className="text-sm">Couldn&apos;t load bills. <button onClick={() => bills.refetch()} className="underline">Try again</button></p>
      ) : (
        <ListCard
          title="Bills"
          subtitle={owed > 0 ? `${formatINR(owed)} left to pay` : undefined}
          actions={<AddAction label="New bill" text="New bill" onClick={() => navigate(newBillPath(pathname, memberId))} />}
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
