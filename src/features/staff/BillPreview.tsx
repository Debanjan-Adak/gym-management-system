import { useGymProfile } from '@/features/public/api'
import { formatINR } from '@/lib/format'
import { mediaUrl } from '@/lib/media'
import { MarkrWord } from '@/components/shared/MarkrBrand'
import { shortDate } from '@/lib/short'
import { todayIst } from '@/features/owner/ist'
import { useBillingSettings } from './billing-api'
import type { BillDraft } from './InvoiceForm'

/** The bill as it will be sent, drawn as a sheet of paper and filled in live while the form changes. Gym details come
 *  from the billing settings and public profile, as on the PDF. Paper stays white on any theme: it is the document. */
export function BillPreview({ draft, memberName, memberPhone, renewing }: {
  draft: BillDraft | null; memberName: string; memberPhone: string; renewing: boolean
}) {
  const settings = useBillingSettings().data
  const profile = useGymProfile().data
  const logo = mediaUrl(profile?.logo_path)
  const d = draft
  const left = d ? Math.max(0, d.total - d.paidNow) : 0
  const state = !d || d.total === 0 ? '' : left === 0 ? 'Paid' : 'Due'

  return (
    <article aria-label="Bill preview" className="rounded-[var(--radius-lg)] bg-white p-5 text-neutral-900 shadow-sm">
      <header className="flex items-start gap-3">
        {logo && <img src={logo} alt="" className="size-12 shrink-0 rounded-md object-contain" />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold leading-tight">{settings?.business_name || profile?.gym_name || 'Your gym'}</p>
          {settings?.billing_address && <p className="line-clamp-2 text-xs text-neutral-500">{settings.billing_address}</p>}
          {settings?.gstin && <p className="text-xs text-neutral-500">GSTIN {settings.gstin}</p>}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-xs font-bold tracking-wide text-neutral-400">BILL</p>
          {state && <p className={`text-sm font-bold ${state === 'Paid' ? 'text-emerald-700' : 'text-amber-700'}`}>{state}</p>}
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
          <dd className="font-semibold tabular-nums">{shortDate(todayIst())}</dd>
          <dd className="text-xs text-neutral-500">{renewing ? 'Renewal' : 'New membership'}</dd>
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
            <tr><td colSpan={3} className="border-t border-dashed border-neutral-300 py-6 text-center text-xs text-neutral-400">Pick a plan to see the bill take shape</td></tr>
          ) : d!.lines.map((l, i) => (
            <tr key={i} className="border-t border-neutral-200 align-top">
              <td className="py-2 pr-2">
                <span className="block font-medium">{l.label || 'Item'}</span>
                {l.discount > 0 && <span className="block text-xs text-neutral-500">{formatINR(l.unit * l.qty)} less {formatINR(l.discount)}</span>}
              </td>
              <td className="py-2 text-right tabular-nums">{l.qty}</td>
              <td className="py-2 text-right font-medium tabular-nums">{formatINR(l.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {d && d.total > 0 && (
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-neutral-300 pt-3 text-sm">
          {d.discount > 0 && (<><dt className="text-neutral-500">Discount</dt><dd className="text-right tabular-nums">− {formatINR(d.discount)}</dd></>)}
          {d.taxPercent > 0 && (<><dt className="text-neutral-500">{d.taxLabel} {d.taxPercent}%{d.inclusive ? ' (included)' : ''}</dt><dd className="text-right tabular-nums">{formatINR(d.tax)}</dd></>)}
          <dt className="text-base font-bold">Total</dt><dd className="text-right text-base font-bold tabular-nums">{formatINR(d.total)}</dd>
          {d.paidNow > 0 && (<><dt className="text-neutral-500">Paid now</dt><dd className="text-right tabular-nums">{formatINR(d.paidNow)}</dd></>)}
          {left > 0 && (<><dt className="font-semibold">Left to pay{d.dueOn ? ` by ${shortDate(d.dueOn)}` : ''}</dt><dd className="text-right font-semibold tabular-nums">{formatINR(left)}</dd></>)}
        </dl>
      )}

      <footer className="mt-4 flex items-end justify-between gap-3 border-t border-neutral-200 pt-3 text-xs text-neutral-500">
        <span className="min-w-0">{settings?.invoice_footer || 'Thank you'}</span>
        <span className="shrink-0">Generated using <MarkrWord className="text-sm" /></span>
      </footer>
    </article>
  )
}
