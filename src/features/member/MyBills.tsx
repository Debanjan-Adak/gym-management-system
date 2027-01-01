import { ArrowClockwise, FilePdf, Receipt } from '@phosphor-icons/react'
import { useState } from 'react'
import { Row, RowGroup } from '@/components/kit'
import { Pager, usePaged } from '@/components/shared/ListCard'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { Spinner } from '@/components/ui/spinner'
import { billState, billTitle, isPartPaid, leftWords } from '@/features/staff/bill-lines'
import { downloadBill } from '@/features/staff/bill-share'
import { useMemberInvoices, type BillWithLines } from '@/features/staff/billing-api'
import { BillPreview } from '@/features/staff/BillPreview'
import { formatINR } from '@/lib/format'
import { useUserId } from './api'
import { shortDate } from './dates'

const TONE = { Paid: 'good', Due: 'warn', 'Part paid': 'warn', Void: 'neutral' } as const

/** The member's own bills. A tap opens one in a window, to read and download; nothing here changes a bill. */
export function MyBills() {
  const bills = useMemberInvoices(useUserId())
  const paged = usePaged(bills.data ?? [], 5)
  // The id stays after closing, so the window keeps its bill while it slides away.
  const [openId, setOpenId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const bill = bills.data?.find((b) => b.id === openId)

  const download = async (b: BillWithLines) => {
    setBusy(true)
    await downloadBill(b)
    setBusy(false)
  }

  return (
    <>
      <RowGroup
        title="Bills"
        count={paged.total || undefined}
        loading={bills.isPending}
        empty={bills.isLoadingError ? 'Couldn’t load your bills. Try again.' : 'No bills yet.'}
        action={bills.isLoadingError ? { label: 'Try again', Icon: ArrowClockwise, onClick: () => void bills.refetch() } : undefined}
      >
        {paged.rows.map((b) => {
          const state = billState(b)
          return (
            <Row
              key={b.id}
              icon={Receipt}
              wrap
              title={billTitle(b.invoice_lines)}
              line={<><span className={b.status === 'DUE' ? 'text-destructive' : b.status === 'PAID' ? 'money' : ''}>{isPartPaid(b) ? leftWords(b) : formatINR(Number(b.total))}</span> · {shortDate(b.issued_on)}</>}
              status={{ label: state, tone: TONE[state] }}
              onClick={() => { setOpenId(b.id); setOpen(true) }}
            />
          )
        })}
      </RowGroup>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
      {bill && (
        <Sheet
          open={open}
          onClose={() => setOpen(false)}
          title={`Bill ${bill.invoice_number}`}
          footer={
            <button type="button" disabled={busy} onClick={() => void download(bill)} className={btn('primary', 'cta', 'w-full')}>
              {busy ? <Spinner /> : <FilePdf weight="fill" aria-hidden="true" />}Download PDF
            </button>
          }
        >
          <BillPreview bill={bill} />
        </Sheet>
      )}
    </>
  )
}
