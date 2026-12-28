import { Printer } from '@phosphor-icons/react'
import { useParams } from 'react-router'
import { PageHead } from '@/components/kit'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { btn } from '@/components/shared/styles'
import { useInvoice } from './billing-api'
import { BillPreview } from './BillPreview'
import { SendBillButton } from './BillSend'

// On paper only the bill is printed: everything beside it is removed, and the boxes around it lose their size and padding,
// so the sheet starts at the top left of the page and no blank page follows.
const printCss = `@media print {
  @page { margin: 12mm; }
  html, body { background: #fff !important; }
  body *:not(.bill-sheet, .bill-sheet *, :has(.bill-sheet)) { display: none !important; }
  :has(> .bill-sheet), :has(.bill-sheet) { display: block !important; margin: 0 !important; padding: 0 !important; max-width: none !important; min-height: 0 !important; transform: none !important; background: none !important; }
  .bill-sheet { max-width: none !important; }
  .bill-sheet > article { padding: 0 !important; box-shadow: none !important; zoom: 1.2; print-color-adjust: exact; }
}`

/** One bill as the paper it prints as, with its two jobs: send its PDF, or print it. The gym details are the ones
 *  saved on the bill when it was made, so later changes don't rewrite it. */
export default function InvoicePrintPage() {
  const { id } = useParams()
  const bill = useInvoice(id)

  if (bill.isPending) return <SkeletonCard className="h-96 rounded-[var(--radius-lg)]" />
  if (bill.isLoadingError) return <p role="alert" className="text-base">Couldn&apos;t load this bill. <button type="button" onClick={() => bill.refetch()} className="min-h-11 underline">Try again</button></p>
  if (!bill.data) return <p className="text-base">This bill isn&apos;t available.</p>

  const b = bill.data

  return (
    <>
      <style>{printCss}</style>
      <div className="mx-auto max-w-2xl">
        <PageHead title="Bill" />
        <div className="mb-4 flex gap-2">
          {b.status !== 'VOID' && <SendBillButton bill={b} className="min-w-0 flex-1" />}
          <button type="button" onClick={() => window.print()} className={btn('secondary', 'lg', 'min-w-0 flex-1')}><Printer weight="fill" aria-hidden="true" />Print</button>
        </div>
        <div className="bill-sheet"><BillPreview bill={b} payments={b.payments} /></div>
      </div>
    </>
  )
}
