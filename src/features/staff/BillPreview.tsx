import { billLogoUrl, useGymProfile } from '@/features/public/api'
import { formatINR } from '@/lib/format'
import { MarkrWord } from '@/components/shared/MarkrBrand'
import { shortDate } from '@/lib/short'
import { todayIst } from '@/features/owner/ist'
import { METHODS, useBillingSettings, type BillWithLines } from './billing-api'
import { gymName } from './comms/templates'
import type { BillDraft } from './InvoiceForm'

type Snap = Partial<Record<'business_name' | 'billing_address' | 'gstin' | 'invoice_header' | 'invoice_footer' | 'member_name' | 'member_phone', string | null>>

/** A saved bill as the preview's lines and totals. */
function draftOf(b: BillWithLines): BillDraft {
  const paid = Number(b.amount_paid)
  return {
    lines: [...b.invoice_lines].sort((x, y) => x.position - y.position).map((l) => ({
      label: l.period_start && l.period_end ? `${l.description} · ${shortDate(l.period_start)} to ${shortDate(l.period_end)}` : l.description, qty: Number(l.quantity), unit: Number(l.unit_price), discount: Number(l.discount_amount), amount: Number(l.amount),
    })),
    subtotal: Number(b.subtotal), discount: Number(b.discount_amount), tax: Number(b.tax_amount), total: Number(b.total),
    taxLabel: b.tax_label, taxPercent: Number(b.tax_percent), inclusive: b.prices_include_tax, paidNow: paid, dueOn: b.due_on,
  }
}

/** The bill as it will be sent (or, with `bill`, as it was saved), drawn as a sheet of paper. Gym details come from the
 *  billing settings and public profile, or from the saved bill's own snapshot. Paper stays white on any theme: it is the document. */
export function BillPreview({ draft, memberName, memberPhone, renewing, bill, payments = [] }: {
  draft?: BillDraft | null; memberName?: string; memberPhone?: string; renewing?: boolean; bill?: BillWithLines
  /** What was paid on a saved bill, one line each under the totals. */
  payments?: { id: string; amount: number; payment_method: string; paid_at: string | null; provider_reference: string | null }[]
}) {
  const live = useBillingSettings().data
  const snap = (bill?.billing_snapshot ?? null) as Snap | null
  const settings = bill ? { business_name: snap?.business_name, billing_address: snap?.billing_address, gstin: snap?.gstin, invoice_header: snap?.invoice_header, invoice_footer: snap?.invoice_footer } : live
  const profile = useGymProfile().data
  const d = bill ? draftOf(bill) : draft ?? null
  memberName = bill ? snap?.member_name || 'Member' : memberName ?? ''
  memberPhone = bill ? snap?.member_phone ?? '' : memberPhone ?? ''
  const kind = bill ? (bill.notes?.startsWith('Renewal') ? 'Renewal' : bill.notes?.startsWith('New membership') ? 'New membership' : '') : renewing ? 'Renewal' : 'New membership'
  const date = bill ? bill.issued_on : todayIst()
  const left = d ? Math.max(0, d.total - d.paidNow) : 0
  const state = bill?.status === 'VOID' ? 'Void' : !d || d.total === 0 ? '' : left === 0 ? 'Paid' : 'Due'

  return (
    <article aria-label="Bill preview" className="rounded-[var(--radius-lg)] bg-white p-4 text-neutral-900 shadow-sm">
      <header className="flex items-start gap-3">
        <img src={billLogoUrl(profile)} alt="" className="size-16 shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold leading-tight">{gymName(settings?.business_name, profile?.gym_name)}</p>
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
          <dd className="truncate font-semibold">{memberName}</dd>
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
            <th className="w-10 pb-1 text-right font-medium">Qty</th>
            <th className="w-24 pb-1 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {(d?.lines ?? []).length === 0 ? (
            <tr><td colSpan={3} className="border-t border-dashed border-neutral-300 py-6 text-center text-xs text-neutral-400">No items yet</td></tr>
          ) : d!.lines.map((l, i) => (
            <tr key={i} className="border-t border-neutral-200 align-top">
              <td className="py-2 pr-2">
                <span className="block font-medium">{l.label || 'Item'}</span>
                {l.discount > 0 && <span className="block text-xs text-neutral-500">{formatINR(l.unit * l.qty)} less {formatINR(l.discount)}</span>}
              </td>
              <td className="py-2 text-right tabular-nums">{l.qty}</td>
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
          {d.paidNow > 0 && (<><dt className="text-neutral-500">{bill ? 'Paid' : 'Paid now'}</dt><dd className="text-right tabular-nums text-emerald-700">{formatINR(d.paidNow)}</dd></>)}
          {left > 0 && (<><dt className="font-semibold">Left to pay{d.dueOn ? ` by ${shortDate(d.dueOn)}` : ''}</dt><dd className="text-right font-semibold tabular-nums text-red-700">{formatINR(left)}</dd></>)}
        </dl>
      )}

      {payments.length > 0 && (
        <div className="mt-4 text-sm">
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

      <footer className="mt-4 flex items-end justify-between gap-3 border-t border-neutral-200 pt-3 text-xs text-neutral-500">
        <span className="min-w-0">{settings?.invoice_footer || 'Thank you'}</span>
        <span className="shrink-0">Generated using <MarkrWord className="text-sm" /></span>
      </footer>
    </article>
  )
}
