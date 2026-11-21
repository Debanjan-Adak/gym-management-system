import { Printer } from '@phosphor-icons/react'
import { useParams } from 'react-router'
import { primaryBtn } from '@/components/shared/Field'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatDate, formatDateTime, formatINR } from '@/lib/format'
import { KIND_LABEL, METHODS, useInvoice } from './billing-api'

const dateOf = (d: string) => formatDate(`${d}T00:00:00+05:30`)
const money = (n: number | string) => formatINR(Number(n))
type Snapshot = Partial<Record<'business_name' | 'billing_address' | 'gstin' | 'invoice_header' | 'invoice_footer' | 'member_name' | 'member_phone' | 'member_email', string | null>>

// On paper only the bill is printed: everything else on the page is hidden and the sheet uses the paper tile tokens.
const printCss = `@media print {
  body * { visibility: hidden !important; }
  .bill-sheet, .bill-sheet * { visibility: visible !important; }
  .bill-sheet { position: absolute; inset: 0; border: 0 !important; border-radius: 0 !important; }
  @page { margin: 12mm; }
}`

/** A printable bill. The gym details are the ones saved on the bill when it was made, so later changes don't rewrite it. */
export default function InvoicePrintPage() {
  const { id } = useParams()
  const bill = useInvoice(id)

  if (bill.isPending) return <SkeletonCard className="h-96 rounded-[var(--radius-lg)]" />
  if (bill.isError) return <p role="alert">Couldn&apos;t load this bill. <button onClick={() => bill.refetch()} className="underline">Try again</button></p>
  if (!bill.data) return <p>This bill isn&apos;t available.</p>

  const b = bill.data
  const s = (b.billing_snapshot ?? {}) as Snapshot
  const balance = Number(b.total) - Number(b.amount_paid)
  const tax = Number(b.tax_percent)
  const method = (m: string) => METHODS.find((x) => x.value === m)?.label ?? m

  return (
    <>
      <style>{printCss}</style>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Bill</h1>
        <button type="button" onClick={() => window.print()} className={`${primaryBtn} inline-flex items-center gap-2`}>
          <Printer size={20} aria-hidden="true" /> Print
        </button>
      </div>

      <article className="bill-sheet mx-auto flex max-w-3xl flex-col gap-5 rounded-[var(--radius-lg)] border bg-[var(--tile-paper)] p-5 text-[var(--tile-paper-fg)] lg:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-2xl font-black">{s.business_name || 'Bill'}</p>
            {s.billing_address && <p className="whitespace-pre-line text-sm">{s.billing_address}</p>}
            {s.gstin && <p className="text-sm">GSTIN {s.gstin}</p>}
          </div>
          <div className="text-right text-sm">
            <p className="font-dot text-2xl leading-none">{b.invoice_number}</p>
            <p className="mt-1">Date {dateOf(b.issued_on)}</p>
            {b.status === 'DUE' && <p>Pay by {dateOf(b.due_on)}</p>}
            <p className="font-semibold">{b.status === 'PAID' ? 'Paid' : b.status === 'VOID' ? 'Void' : 'Due'}</p>
          </div>
        </header>
        {s.invoice_header && <p className="whitespace-pre-line text-sm">{s.invoice_header}</p>}

        <div className="text-sm">
          <p className="opacity-70">Bill to</p>
          <p className="font-semibold">{s.member_name || 'Member'}</p>
          {s.member_phone && <p>{s.member_phone}</p>}
          {s.member_email && <p>{s.member_email}</p>}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-sm">
            <thead>
              <tr className="border-b border-current text-left">
                <th className="py-2 pr-2 font-semibold">Item</th>
                <th className="py-2 pr-2 text-right font-semibold">Qty</th>
                <th className="py-2 pr-2 text-right font-semibold">Price</th>
                <th className="py-2 pr-2 text-right font-semibold">Discount</th>
                <th className="py-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {b.invoice_lines.map((l) => (
                <tr key={l.id} className="border-b border-dashed border-current/40 align-top">
                  <td className="py-2 pr-2">
                    <p>{l.description}</p>
                    <p className="text-xs opacity-70">
                      {KIND_LABEL[l.line_kind] ?? l.line_kind}
                      {l.period_start && l.period_end && ` · ${dateOf(l.period_start)} to ${dateOf(l.period_end)}`}
                    </p>
                  </td>
                  <td className="py-2 pr-2 text-right">{l.quantity}</td>
                  <td className="py-2 pr-2 text-right">{money(l.unit_price)}</td>
                  <td className="py-2 pr-2 text-right">
                    {Number(l.discount_amount) > 0 ? <>{money(l.discount_amount)}{l.discount_kind === 'PERCENT' && <span className="opacity-70"> ({Number(l.discount_value)}%)</span>}</> : '–'}
                  </td>
                  <td className="py-2 text-right">{money(l.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="ml-auto grid w-full max-w-xs grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
          <dt>Price</dt><dd className="text-right">{money(b.subtotal)}</dd>
          {Number(b.discount_amount) > 0 && (<><dt>Discount</dt><dd className="text-right">− {money(b.discount_amount)}</dd></>)}
          {tax > 0 && (
            <>
              <dt>Taxable value</dt><dd className="text-right">{money(b.taxable_amount)}</dd>
              <dt>{b.tax_label} {tax}%{b.prices_include_tax ? ' (included)' : ''}</dt><dd className="text-right">{money(b.tax_amount)}</dd>
            </>
          )}
          <dt className="border-t border-current pt-1 font-semibold">Total</dt><dd className="border-t border-current pt-1 text-right font-semibold">{money(b.total)}</dd>
          <dt>Paid</dt><dd className="text-right">{money(b.amount_paid)}</dd>
          {b.status === 'DUE' && (<><dt className="font-semibold">Left to pay</dt><dd className="text-right font-semibold">{money(balance)}</dd></>)}
        </dl>

        {b.payments.length > 0 && (
          <div className="text-sm">
            <p className="font-semibold">Payments</p>
            <ul>
              {b.payments.map((p) => (
                <li key={p.id}>{p.paid_at ? formatDateTime(p.paid_at) : ''} · {method(p.payment_method)} · {money(p.amount)}{p.provider_reference ? ` · Ref ${p.provider_reference}` : ''}</li>
              ))}
            </ul>
          </div>
        )}
        {b.notes && <p className="text-sm">Note: {b.notes}</p>}
        {s.invoice_footer && <p className="whitespace-pre-line border-t border-dashed border-current/40 pt-3 text-sm">{s.invoice_footer}</p>}
      </article>
    </>
  )
}
