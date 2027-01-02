import { CaretDown, Plus, X } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { formatINR } from '@/lib/format'
import {
  billTotals, KIND_LABEL, lineMath, METHODS, useBillingSettings, useCreateInvoice, useMemberPtFees, useServicePlans,
  type DraftLine, type LineKind,
} from './billing-api'
import { useActivePlans, type PaymentMethod } from './staff-api'
import { billError } from './renewal'
import { countWords, lineNote } from './bill-lines'
import { todayIst } from '@/features/owner/ist'
import { Field, SelectField } from '@/components/shared/Field'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { useUnsaved } from '@/components/shared/Window'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { useWide } from '@/lib/useWide'
import { DateInput } from '@/components/shared/DateInput'
import { btn as btnCls } from '@/components/shared/styles'

const small = 'inline-flex h-11 items-center gap-2 rounded-full border px-4 text-base font-medium hover:bg-foreground/10 disabled:opacity-50'


// Form state for one line. `pick` is the chosen item: a plan id, "svc:<id>" or "tc:<trainer assignment id>".
type Row = { id: string; kind: LineKind; pick: string; qty: string; dKind: 'FIXED' | 'PERCENT'; dValue: string; desc: string; price: string }
const newRow = (kind: LineKind): Row => ({ id: crypto.randomUUID(), kind, pick: '', qty: '1', dKind: 'FIXED', dValue: '', desc: '', price: '' })
const num = (s: string) => (s.trim() === '' ? 0 : Number(s))

type SavedDraft = { rows: Row[]; dueOn: string; notes: string; payNow: string; method: PaymentMethod; reference: string; paid: Paid }
/** A phone asks this first; the amount and method only follow from it. */
type Paid = 'none' | 'full' | 'part'

/** What the form holds right now, for a live preview next to it. */
export type BillDraft = {
  lines: { label: string; /** Length, or quantity when more than one. */ note: string; qty: number; unit: number; discount: number; amount: number }[]
  subtotal: number; discount: number; tax: number; total: number; taxLabel: string; taxPercent: number; inclusive: boolean
  paidNow: number; dueOn: string
}

/** Make a bill for a member: membership, PT, services (and, for the owner, any other item), each with its own ₹ or % discount.
 *  The tax preview follows the billing settings. A payment can be recorded now, in full or in part, or later.
 *  A phone shows the item and whether it is paid; discount, date, note and the kind of bill open on tap. */
export function InvoiceForm({ memberId, owner, onClose, onSaved, noPlan, renewing, lastPlan, billKind, onDraft, onDirty }: {
  memberId: string; owner: boolean; onClose: () => void
  /** Called with the new bill's id. */
  onSaved: (billId: string) => void
  /** A renewal is blocked: anything but a membership can still be billed. */
  noPlan?: boolean
  /** Set from the New bill page: true = a previous member renewing, false = a new member. Added to the bill's note. */
  renewing?: boolean
  /** Name of the plan they had: picked for them when they renew. */
  lastPlan?: string
  /** Shown under More options on a phone. */
  billKind?: ReactNode
  /** Called with the lines and totals as they change. */
  onDraft?: (d: BillDraft) => void
  /** Told whether anything has been typed or picked, so the caller can ask before dropping it. */
  onDirty?: (dirty: boolean) => void
}) {
  const plans = useActivePlans()
  const services = useServicePlans(true)
  const ptFees = useMemberPtFees(memberId)
  const settings = useBillingSettings()
  const create = useCreateInvoice()
  // A half-made bill survives a reload or a discarded background tab (this tab only); cleared once it is saved.
  const draftKey = `invoice-draft-${memberId}`
  const [saved] = useState(() => { try { return JSON.parse(sessionStorage.getItem(draftKey) ?? 'null') as Partial<SavedDraft> | null } catch { return null } })
  const [rows, setRows] = useState<Row[]>(() => {
    const kept = (saved?.rows ?? []).filter((r) => !noPlan || r.kind !== 'MEMBERSHIP')
    return kept.length ? kept : [newRow(noPlan ? 'SERVICE' : 'MEMBERSHIP')]
  })
  const [dueOn, setDueOn] = useState(saved?.dueOn ?? todayIst())
  const [notes, setNotes] = useState(saved?.notes ?? '')
  const [payNow, setPayNow] = useState(saved?.payNow ?? '')
  const [paid, setPaid] = useState<Paid>(saved?.paid ?? (saved?.payNow ? 'part' : 'none'))
  const [otherType, setOtherType] = useState(false)
  const [discounting, setDiscounting] = useState<string[]>([])
  const wide = useWide()
  const [method, setMethod] = useState<PaymentMethod>(saved?.method ?? 'CASH')
  const [reference, setReference] = useState(saved?.reference ?? '')
  useEffect(() => {
    try { sessionStorage.setItem(draftKey, JSON.stringify({ rows, dueOn, notes, payNow, method, reference, paid })) } catch { /* ignore */ }
  }, [draftKey, rows, dueOn, notes, payNow, method, reference, paid])
  // Closing the window drops the draft: the next bill starts clean. A reload or a discarded tab never gets here, so it keeps it.
  useEffect(() => () => { try { sessionStorage.removeItem(draftKey) } catch { /* ignore */ } }, [draftKey])
  const offered = useRef(false)
  useEffect(() => {
    if (offered.current || !renewing || !lastPlan || !plans.data) return
    offered.current = true
    const last = plans.data.find((p) => p.name === lastPlan)
    if (last) setRows((rs) => (rs.length === 1 && rs[0].kind === 'MEMBERSHIP' && !rs[0].pick ? [{ ...rs[0], pick: last.id }] : rs))
  }, [renewing, lastPlan, plans.data])
  // Only what a person typed or picked counts: the plan filled in for a renewal and today's date do not.
  const filled = (renewing && plans.data?.find((p) => p.name === lastPlan)?.id) || ''
  const dirty = !!(notes || payNow || reference || otherType || rows.length > 1) || dueOn !== todayIst() || method !== 'CASH' || paid !== 'none'
    || rows.some((r) => r.kind !== (noPlan ? 'SERVICE' : 'MEMBERSHIP') || !!(r.desc || r.price || r.dValue) || r.qty !== '1' || (r.pick !== '' && r.pick !== filled))
  useUnsaved(dirty)
  useEffect(() => {
    onDirty?.(dirty)
    return () => onDirty?.(false)
  }, [dirty, onDirty])
  const [leaving, setLeaving] = useState(false)
  const [key, setKey] = useState(() => crypto.randomUUID()) // one key per bill, so a double tap cannot bill twice

  const set = (id: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  const priced = rows.map((r) => {
    let unit: number | null = null
    let qty = Math.max(1, Math.floor(num(r.qty)) || 1)
    if (r.kind === 'MEMBERSHIP') {
      const p = plans.data?.find((x) => x.id === r.pick)
      unit = p ? Number(p.price) : null
      qty = 1
    } else if (r.kind === 'CUSTOM') {
      unit = r.price.trim() === '' ? null : num(r.price)
    } else if (r.pick.startsWith('svc:')) {
      const s = services.data?.find((x) => x.id === r.pick.slice(4))
      unit = s ? Number(s.price) : null
    } else if (r.pick.startsWith('tc:')) {
      const t = ptFees.data?.find((x) => x.id === r.pick.slice(3))
      unit = t ? t.fee : null
    }
    const m = lineMath(unit ?? 0, qty, num(r.dValue) ? r.dKind : undefined, num(r.dValue))
    const ready = unit !== null && Number.isFinite(unit) && unit >= 0 && (r.kind !== 'CUSTOM' || r.desc.trim() !== '')
    return { row: r, qty, ready, ...m }
  })
  const allReady = priced.length > 0 && priced.every((p) => p.ready && p.valid)
  const tax = Number(settings.data?.tax_percent ?? 0)
  const inclusive = settings.data?.prices_include_tax ?? true
  const totals = billTotals(priced, tax, inclusive)
  const pay = wide || paid === 'part' ? num(payNow) : paid === 'full' ? totals.total : 0
  const payValid = Number.isFinite(pay) && pay >= 0 && pay <= totals.total

  const labelOf = (r: Row) => {
    if (r.kind === 'CUSTOM') return r.desc.trim()
    if (r.kind === 'MEMBERSHIP') { const p = plans.data?.find((x) => x.id === r.pick); return p?.name ?? '' }
    if (r.pick.startsWith('svc:')) return services.data?.find((x) => x.id === r.pick.slice(4))?.name ?? ''
    const t = ptFees.data?.find((x) => x.id === r.pick.slice(3))
    return t ? `Monthly fee with ${t.trainer}` : ''
  }
  const noteOf = (r: Row, qty: number) => {
    if (r.kind === 'MEMBERSHIP') { const p = plans.data?.find((x) => x.id === r.pick); return p ? countWords(p.duration_days, 'day') : '' }
    const days = r.kind === 'PERSONAL_TRAINING' && r.pick.startsWith('svc:') ? services.data?.find((x) => x.id === r.pick.slice(4))?.duration_days : null
    if (days) return countWords(days * qty, 'day')
    return lineNote({ line_kind: r.kind, quantity: qty, period_start: null, period_end: null, trainer_client_id: r.pick.startsWith('tc:') ? r.pick.slice(3) : null })
  }
  /** What the number beside a line counts. */
  const qtyLabel = (r: Row) => (r.kind !== 'PERSONAL_TRAINING' ? 'Qty' : r.pick.startsWith('tc:') ? 'Months' : 'How many')
  const draft: BillDraft = {
    lines: priced.filter((p) => p.ready).map((p) => ({ label: labelOf(p.row), note: noteOf(p.row, p.qty), qty: p.qty, unit: p.qty ? p.gross / p.qty : 0, discount: p.discount, amount: p.amount })),
    subtotal: totals.subtotal, discount: totals.discount, tax: totals.tax, total: totals.total,
    taxLabel: settings.data?.tax_label ?? 'Tax', taxPercent: tax, inclusive, paidNow: payValid ? pay : 0, dueOn,
  }
  const sig = JSON.stringify(draft)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { onDraft?.(draft) }, [sig])

  const toLine = (p: (typeof priced)[number]): DraftLine => {
    const r = p.row
    const discount = num(r.dValue) ? { discount_kind: r.dKind, discount_value: num(r.dValue) } : {}
    if (r.kind === 'MEMBERSHIP') return { kind: r.kind, plan_id: r.pick, ...discount }
    if (r.kind === 'CUSTOM') return { kind: r.kind, description: r.desc.trim(), unit_price: num(r.price), quantity: p.qty, ...discount }
    const ref = r.pick.startsWith('svc:') ? { service_plan_id: r.pick.slice(4) } : { trainer_client_id: r.pick.slice(3) }
    return { kind: r.kind, ...ref, quantity: p.qty, ...discount }
  }

  const kinds = (['MEMBERSHIP', 'PERSONAL_TRAINING', 'SERVICE', 'CUSTOM'] as LineKind[]).filter((k) => (owner || k !== 'CUSTOM') && (!noPlan || k !== 'MEMBERSHIP'))
  const ptOptions = [
    ...(services.data ?? []).filter((s) => s.kind === 'PERSONAL_TRAINING').map((s) => ({ value: `svc:${s.id}`, label: [s.name, s.duration_days && countWords(s.duration_days, 'day'), formatINR(Number(s.price))].filter(Boolean).join(' · ') })),
    ...(ptFees.data ?? []).map((t) => ({ value: `tc:${t.id}`, label: `Monthly fee with ${t.trainer} · ${formatINR(t.fee)}` })),
  ]
  const serviceOptions = (services.data ?? []).filter((s) => s.kind === 'SERVICE').map((s) => ({ value: `svc:${s.id}`, label: `${s.name} · ${formatINR(Number(s.price))}` }))

  // Why the bill cannot be saved yet, said beside the buttons instead of only greying them out.
  const missing = priced.find((p) => !p.ready)?.row.kind
  const todo = plans.isPending || services.isPending ? '' : missing === 'MEMBERSHIP' ? 'Choose a plan to save' : missing === 'CUSTOM' ? 'Add the item name and price to save' : missing ? 'Choose an item to save' : ''
  const planOptions = (plans.data ?? []).filter((pl) => renewing !== false || !pl.is_renewal)
  const sectionTitle = 'text-base font-bold'
  const addItem = rows.length < 20 && (
    <button type="button" onClick={() => setRows((rs) => [...rs, newRow('SERVICE')])} className={`${small} self-start`}>
      <Plus size={16} aria-hidden="true" /> Add item
    </button>
  )
  const dateAndNote = (
    <section aria-label="Due date and note" className="grid gap-4 sm:grid-cols-2">
      <label className="odl-field">
        <span className="odl-name">Pay by</span>
        <DateInput value={dueOn} min={todayIst()} onChange={(e) => setDueOn(e.target.value)} className="odl-input" />
      </label>
      <Field label="Note" placeholder="Optional" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} />
    </section>
  )

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault()
        if (!allReady || !payValid) return
        create.mutate(
          {
            memberId, lines: priced.map(toLine), dueOn: dueOn || null, key,
            notes: [renewing === undefined ? '' : renewing ? 'Renewal' : 'New membership', notes.trim()].filter(Boolean).join(' · '),
            payment: pay > 0 ? { amount: pay, method, reference: reference.trim() } : null,
          },
          { onSuccess: (id) => { try { sessionStorage.removeItem(draftKey) } catch { /* ignore */ } setKey(crypto.randomUUID()); onSaved(id) } },
        )
      }}
    >
      <h2 className={`text-lg font-extrabold leading-none ${onDraft ? 'sr-only' : ''}`}>New bill</h2>

      <section aria-label="What is being billed" className="flex flex-col gap-3">
        {(wide || rows.length > 1) && <h3 className={sectionTitle}>Items</h3>}
        {priced.map((p, i) => {
          const r = p.row
          const options = r.kind === 'PERSONAL_TRAINING' ? ptOptions : serviceOptions
          return (
            <fieldset key={r.id} className="kit-tone-ink kit-card flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
              <legend className="sr-only">Item {i + 1}</legend>
              {/* A phone starts with the plan; the type shows once there is a choice to make. */}
              <div className={`flex items-end gap-3 ${wide || rows.length > 1 || r.kind !== 'MEMBERSHIP' || otherType ? '' : 'hidden'}`}>
                <div className="min-w-0 flex-1">
                  <SelectField label="Type" value={r.kind} onChange={(e) => set(r.id, { kind: e.target.value as LineKind, pick: '' })}>
                    {kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                  </SelectField>
                </div>
                {rows.length > 1 && (
                  <button type="button" aria-label="Remove item" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))} className="mb-px grid size-12 shrink-0 place-items-center rounded-full border hover:bg-foreground/10">
                    <X size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
              {r.kind === 'MEMBERSHIP' && (
                <SelectField label="Plan" value={r.pick} onChange={(e) => set(r.id, { pick: e.target.value })}>
                  <option value="">Choose a plan</option>
                  {planOptions.map((pl) => <option key={pl.id} value={pl.id}>{pl.name} · {pl.duration_days} days · {formatINR(Number(pl.price))}</option>)}
                </SelectField>
              )}
              {(r.kind === 'PERSONAL_TRAINING' || r.kind === 'SERVICE') && (
                options.length === 0 ? (
                  <p className="text-base text-muted-foreground">
                    {r.kind === 'PERSONAL_TRAINING' ? 'No PT plans yet, and no trainer with a monthly fee for this member.' : 'No services yet.'}{' '}
                    {owner ? 'Add them in PT plans & services.' : 'The owner adds them.'}
                  </p>
                ) : (
                  <SelectField label={KIND_LABEL[r.kind]} value={r.pick} onChange={(e) => set(r.id, { pick: e.target.value })}>
                    <option value="">Choose one</option>
                    {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </SelectField>
                )
              )}
              {r.kind === 'CUSTOM' && (
                <div className="grid grid-cols-[1fr_8rem] gap-3">
                  <Field label="Item name" placeholder="What is this for" value={r.desc} onChange={(e) => set(r.id, { desc: e.target.value })} maxLength={200} />
                  <Field label="Price (₹)" inputMode="decimal" value={r.price} onChange={(e) => set(r.id, { price: e.target.value })} />
                </div>
              )}
              {!wide && r.kind !== 'MEMBERSHIP' && <Field label={qtyLabel(r)} inputMode="numeric" value={r.qty} onChange={(e) => set(r.id, { qty: e.target.value })} />}
              {!wide && (
                <div className="flex flex-wrap gap-2 empty:hidden">
                  {!r.dValue && !discounting.includes(r.id) && <button type="button" onClick={() => setDiscounting((d) => [...d, r.id])} className={small}><Plus size={16} aria-hidden="true" />Discount</button>}
                  {rows.length === 1 && r.kind === 'MEMBERSHIP' && !otherType && <button type="button" onClick={() => setOtherType(true)} className={small}>Not a plan</button>}
                </div>
              )}
              {(wide || r.dValue || discounting.includes(r.id)) && <div className={!wide ? 'grid grid-cols-2 gap-3' : r.kind === 'MEMBERSHIP' ? 'grid grid-cols-[minmax(0,1fr)_7rem] gap-3' : 'grid grid-cols-[6rem_minmax(0,1fr)_7rem] gap-3'}>
                {wide && r.kind !== 'MEMBERSHIP' && <Field label={qtyLabel(r)} inputMode="numeric" value={r.qty} onChange={(e) => set(r.id, { qty: e.target.value })} />}
                <Field label="Discount" placeholder="None" inputMode="decimal" value={r.dValue} error={p.valid ? undefined : 'Discount is more than the price.'} onChange={(e) => set(r.id, { dValue: e.target.value })} />
                <SelectField label="Off by" value={r.dKind} onChange={(e) => set(r.id, { dKind: e.target.value as 'FIXED' | 'PERCENT' })}>
                  <option value="FIXED">₹ off</option>
                  <option value="PERCENT">% off</option>
                </SelectField>
              </div>}
              {p.ready && (wide || p.discount > 0 || rows.length > 1) && <p className="text-right text-base text-muted-foreground">{p.discount > 0 && <>{formatINR(p.gross)} − {formatINR(p.discount)} = </>}<span className="money font-semibold">{formatINR(p.amount)}</span></p>}
            </fieldset>
          )
        })}
        {(wide || rows.length > 1) && addItem}
      </section>

      {wide && dateAndNote}

      <dl className={`grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-[var(--radius-lg)] bg-secondary p-4 text-base ${onDraft && (wide || (totals.discount === 0 && tax === 0)) ? 'hidden' : ''}`}>
        <dt className="text-muted-foreground">Price</dt><dd className="money text-right">{formatINR(totals.subtotal)}</dd>
        {totals.discount > 0 && (<><dt className="text-muted-foreground">Discount</dt><dd className="text-right">− {formatINR(totals.discount)}</dd></>)}
        {tax > 0 && (
          <>
            <dt className="text-muted-foreground">{settings.data?.tax_label} {tax}% {inclusive ? '(included)' : ''}</dt>
            <dd className="text-right">{inclusive ? '' : '+ '}{formatINR(totals.tax)}</dd>
          </>
        )}
        <dt className="font-semibold">Total</dt><dd className="money text-right text-2xl font-black leading-none tabular-nums">{formatINR(totals.total)}</dd>
      </dl>

      {wide && (<section aria-label="Payment" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className={sectionTitle}>Paid now</h3>
          <button type="button" onClick={() => setPayNow(String(totals.total))} disabled={!allReady} className={btnCls('secondary', 'sm')}>Paid in full</button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (₹)" placeholder={`Up to ${formatINR(totals.total)}`} inputMode="decimal" error={payValid ? undefined : 'More than the total.'} value={payNow} onChange={(e) => setPayNow(e.target.value)} />
          <SelectField label="Method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
            {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </SelectField>
        </div>
        {pay > 0 && <Field label="Reference or UTR" placeholder="Optional" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />}
      </section>)}

      {!wide && (
        <section aria-label="Payment" className="flex flex-col gap-3">
          <h3 className={sectionTitle}>Paid now?</h3>
          <FilterTabs label="Paid now" value={paid} onChange={setPaid} tabs={[{ id: 'none', label: 'Not yet' }, { id: 'full', label: 'In full' }, { id: 'part', label: 'Part' }]} />
          {paid === 'part' && <Field label="Amount (₹)" placeholder={`Up to ${formatINR(totals.total)}`} inputMode="decimal" error={payValid ? undefined : 'More than the total.'} value={payNow} onChange={(e) => setPayNow(e.target.value)} />}
          {paid !== 'none' && (
            <SelectField label="Paid by" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
              {METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </SelectField>
          )}
        </section>
      )}

      {!wide && (
        <details className="group">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 text-base font-bold">More options<CaretDown size={20} weight="bold" aria-hidden="true" className="transition-transform group-open:rotate-180" /></summary>
          <div className="flex flex-col gap-4 pt-2">
            {billKind}
            {rows.length === 1 && addItem}
            {dateAndNote}
            {pay > 0 && <Field label="Reference or UTR" placeholder="Optional" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />}
          </div>
        </details>
      )}

      {create.isError && <p role="alert" className="text-base text-[var(--danger)]">{billError(create.error, "Couldn't save the bill. Try again.")}</p>}
      {wide ? (
      <div className="flex flex-wrap items-center gap-3 [&>button]:max-lg:flex-1">
        <button aria-busy={create.isPending} type="submit" disabled={!allReady || !payValid || create.isPending} className={btnCls('primary', 'lg', 'lg:w-fit')}>
          {create.isPending ? <>{create.isPaused ? 'Waiting for connection…' : 'Saving…'}</> : 'Save bill'}
        </button>
        <button type="button" onClick={() => (dirty ? setLeaving(true) : onClose())} className={btnCls('quiet', 'lg', 'lg:w-fit')}>Close</button>
        {todo && <p role="status" className="text-base font-bold text-[var(--warning)]">{todo}</p>}
      </div>
      ) : (
        // Always in view: what it comes to, and the way to finish.
        <div className="sticky bottom-[calc(-1*max(1.5rem,env(safe-area-inset-bottom)))] z-10 -mx-4 -mb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col gap-3 border-t bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          {todo && <p role="status" className="text-base font-bold text-[var(--warning)]">{todo}</p>}
          <p className="flex items-baseline justify-between text-base font-bold">Total<span className="money text-2xl font-black tabular-nums">{formatINR(totals.total)}</span></p>
          <button aria-busy={create.isPending} type="submit" disabled={!allReady || !payValid || create.isPending} className={btnCls('primary', 'lg', 'w-full')}>{create.isPending ? 'Saving…' : 'Save bill'}</button>
        </div>
      )}
      <ConfirmSheet open={leaving} title="Leave without saving?" body="Your changes will be lost." confirmLabel="Leave" danger onConfirm={() => { setLeaving(false); onClose() }} onClose={() => setLeaving(false)} />
    </form>
  )
}
