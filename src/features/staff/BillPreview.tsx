import { billLogoUrl, useGymProfile } from '@/features/public/api'
import { formatINR } from '@/lib/format'
import { MarkrWord } from '@/components/shared/MarkrBrand'
import { shortDate } from '@/lib/short'
import { todayIst } from '@/features/owner/ist'
import { METHODS, useBillingSettings, useInvoice, type BillWithLines } from './billing-api'
import { isPartPaid, lineName, lineNote } from './bill-lines'
import { gymName } from './comms/templates'
import type { BillDraft } from './InvoiceForm'

type Snap = Partial<Record<'business_name' | 'billing_address' | 'gstin' | 'invoice_header' | 'invoice_footer' | 'member_name' | 'member_phone', string | null>>

/** A saved bill as the preview's lines and totals. */
function draftOf(b: BillWithLines): BillDraft {
  const paid = Number(b.amount_paid)
  return {
    lines: [...b.invoice_lines].sort((x, y) => x.position - y.position).map((l) => ({
      label: lineName(l), note: [lineNote(l), l.period_start && l.period_end ? `${shortDate(l.period_start)} to ${shortDate(l.period_end)}` : ''].filter(Boolean).join(' · '),
      qty: Number(l.quantity), unit: Number(l.unit_price), discount: Number(l.discount_amount), amount: Number(l.amount),
    })),
    subtotal: Number(b.subtotal), discount: Number(b.discount_amount), tax: Number(b.tax_amount), total: Number(b.total),
    taxLabel: b.tax_label, taxPercent: Number(b.tax_percent), inclusive: b.prices_include_tax, paidNow: paid, dueOn: b.due_on,
  }
}

/** The bill as it will be sent (or, with `bill`, as it was saved), drawn as a sheet of paper. Gym details come from the
 *  billing settings and public profile, or from the saved bill's own snapshot. Paper stays white on any theme: it is the document. */
export function BillPreview({ draft, memberName, memberPhone, renewing, bill }: {
  draft?: BillDraft | null; memberName?: string; memberPhone?: string; renewing?: boolean; bill?: BillWithLines
}) {
  const live = useBillingSettings().data
  // What was paid on a saved bill, one line each above the amount paid.
  const saved = useInvoice(bill?.id)
  const payments = saved.data?.payments ?? []
  const snap = (bill?.billing_snapshot ?? null) as Snap | null
  const settings = bill ? { business_name: snap?.business_name, billing_address: snap?.billing_address, gstin: snap?.gstin, invoice_header: snap?.invoice_header, invoice_footer: snap?.invoice_footer } : live
  const profile = useGymProfile().data
  const d = bill ? draftOf(bill) : draft ?? null
  memberName = bill ? snap?.member_name || 'Member' : memberName ?? ''
  memberPhone = bill ? snap?.member_phone ?? '' : memberPhone ?? ''
  const kind = bill ? (bill.notes?.startsWith('Renewal') ? 'Renewal' : bill.notes?.startsWith('New membership') ? 'New membership' : '') : renewing ? 'Renewal' : 'New membership'
  const date = bill ? bill.issued_on : todayIst()
  const left = d && bill?.status !== 'VOID' ? Math.max(0, d.total - d.paidNow) : 0
  const state = bill?.status === 'VOID' ? 'Void' : !d || d.total === 0 ? '' : left === 0 ? 'Paid'
    : isPartPaid({ status: 'DUE', total: d.total, amount_paid: d.paidNow }) ? 'Part paid' : 'Due'

  return (
    <article aria-label="Bill preview" className="rounded-[var(--radius-lg)] bg-white p-4 text-neutral-900 shadow-sm">
      {/* Fixed orange: paper looks the same in every theme. Same value as --accent. */}
      <p className="mb-2 text-right leading-none"><MarkrWord className="text-4xl !text-[#ff7a1a]" /></p>
      <header className="flex items-start gap-3">
        <img src={billLogoUrl(profile)} alt="" className="size-16 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-3 text-base font-bold leading-tight [overflow-wrap:anywhere]">{gymName(settings?.business_name, profile?.gym_name)}</p>
          {settings?.billing_address && <p className="line-clamp-2 text-xs text-neutral-500">{settings.billing_address}</p>}
          {settings?.gstin && <p className="text-xs text-neutral-500">GSTIN {settings.gstin}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs font-bold tracking-wide text-neutral-400">{bill ? bill.invoice_number : 'BILL'}</p>
          {state && <p className={`text-sm font-bold ${state === 'Paid' ? 'text-emerald-700' : state === 'Void' ? 'text-neutral-500' : 'text-amber-700'}`}>{state}</p>}
        </div>
      </header>

      <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-neutral-200 py-3 text-sm">
        <div className="min-w-0">
          <dt className="text-xs text-neutral-500">Bill to</dt>
          <dd className="font-semibold [overflow-wrap:anywhere]">{memberName}</dd>
          {memberPhone && <dd className="truncate text-xs text-neutral-500">{memberPhone}</dd>}
        </div>
        <div className="text-right">
          <dt className="text-xs text-neutral-500">Date</dt>
          <dd className="font-semibold tabular-nums">{shortDate(date)}</dd>
          {kind && <dd className="text-xs text-neutral-500">{kind}</dd>}
        </div>
      </dl>

      {settings?.invoice_header && <p className="mt-3 text-xs text-neutral-600">{settings.invoice_header}</p>}

      <table className="mt-3 w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-neutral-500">
            <th className="pb-1 font-medium">Item</th>
            <th className="w-24 pb-1 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {(d?.lines ?? []).length === 0 ? (
            <tr><td colSpan={2} className="border-t border-dashed border-neutral-300 py-6 text-center text-xs text-neutral-400">No items yet</td></tr>
          ) : d!.lines.map((l, i) => (
            <tr key={i} className="border-t border-neutral-200 align-top">
              <td className="py-2 pr-2">
                <span className="block font-medium [overflow-wrap:anywhere]">{l.label || 'Item'}</span>
                {l.note && <span className="block text-xs text-neutral-500">{l.note}</span>}
                {l.discount > 0 && <span className="block text-xs text-neutral-500">{formatINR(l.unit * l.qty)} less {formatINR(l.discount)}</span>}
              </td>
              <td className="py-2 text-right font-medium tabular-nums text-emerald-700">{formatINR(l.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {d && d.total > 0 && (
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-neutral-300 pt-3 text-sm">
          {d.discount > 0 && (<><dt className="text-neutral-500">Discount</dt><dd className="text-right tabular-nums">− {formatINR(d.discount)}</dd></>)}
          {d.taxPercent > 0 && (<><dt className="text-neutral-500">{d.taxLabel} {d.taxPercent}%{d.inclusive ? ' (included)' : ''}</dt><dd className="text-right tabular-nums">{formatINR(d.tax)}</dd></>)}
          <dt className="text-base font-bold">Total</dt><dd className="text-right text-base font-bold tabular-nums text-emerald-700">{formatINR(d.total)}</dd>
        </dl>
      )}

      {bill && saved.isError && (
        <p role="alert" className="mt-3 text-sm">Couldn&apos;t load the payments. <button type="button" onClick={() => void saved.refetch()} className="min-h-11 underline">Try again</button></p>
      )}
      {bill && saved.isPending && Number(bill.amount_paid) > 0 && <div aria-busy="true" aria-label="Loading payments" className="mt-3 h-10 animate-pulse rounded-md bg-neutral-100" />}
      {payments.length > 0 && (
        <div className="mt-3 text-sm">
          <p className="font-semibold">Payments</p>
          <ul>
            {payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-4 text-neutral-600">
                <span className="min-w-0 [overflow-wrap:anywhere]">{[p.paid_at && shortDate(p.paid_at), METHODS.find((m) => m.value === p.payment_method)?.label ?? p.payment_method, p.provider_reference].filter(Boolean).join(', ')}</span>
                <span className="shrink-0 tabular-nums text-emerald-700">{formatINR(Number(p.amount))}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {d && d.total > 0 && (d.paidNow > 0 || left > 0) && (
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
          {d.paidNow > 0 && (<><dt className="text-neutral-500">{bill ? 'Paid' : 'Paid now'}</dt><dd className="text-right tabular-nums text-emerald-700">{formatINR(d.paidNow)}</dd></>)}
          {left > 0 && (<><dt className="font-semibold">Left to pay{d.dueOn ? ` by ${shortDate(d.dueOn)}` : ''}</dt><dd className="text-right font-semibold tabular-nums text-red-700">{formatINR(left)}</dd></>)}
        </dl>
      )}

      <footer className="mt-4 flex items-end justify-between gap-3 border-t border-neutral-200 pt-3 text-xs text-neutral-500">
        <span className="min-w-0">{settings?.invoice_footer || 'Thank you'}</span>
        <span className="shrink-0">Generated using <MarkrWord className="text-sm !text-[#ff7a1a]" /></span>
      </footer>
    </article>
  )
}
