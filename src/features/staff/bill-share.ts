import { waHref } from '@/lib/contact'
import { formatINR } from '@/lib/format'
import { makePdf, type PdfBlock } from '@/lib/pdf'
import { APP_ICON, gymLogoUrl } from '@/features/public/api'
import { shareOrDownload } from '@/lib/share'
import { supabase } from '@/lib/supabase/client'
import { toast } from '@/lib/toast'
import { KIND_LABEL, type BillWithLines } from './billing-api'

// The gym and member details are the ones saved on the bill when it was made (billing_snapshot), as on the print page.
type Snapshot = Partial<Record<'business_name' | 'billing_address' | 'gstin' | 'invoice_header' | 'invoice_footer' | 'member_name' | 'member_phone', string | null>>

const day = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const money = (n: number | string) => formatINR(Number(n))
const STATE: Record<string, string> = { PAID: 'Paid', DUE: 'Due', VOID: 'Void' }

/** The gym's logo link and name from its public profile (the name is used when the bill settings have none). */
async function gymProfile() {
  const { data } = await supabase.from('gym_public_profile').select('logo_path, gym_name, updated_at').maybeSingle()
  return { logo: gymLogoUrl(data) ?? new URL(APP_ICON, window.location.origin).href, name: data?.gym_name ?? null }
}

/** The bill as an A4 PDF: gym, bill to, the lines, the totals and what is left to pay. */
export async function billPdf(b: BillWithLines) {
  const s = (b.billing_snapshot ?? {}) as Snapshot
  const gym = await gymProfile().catch(() => ({ logo: null, name: null }))
  const tax = Number(b.tax_percent)
  const left = Number(b.total) - Number(b.amount_paid)
  const totals: (string | number)[][] = [['Price', money(b.subtotal)]]
  if (Number(b.discount_amount) > 0) totals.push(['Discount', `- ${money(b.discount_amount)}`])
  if (tax > 0) totals.push([`${b.tax_label} ${tax}%${b.prices_include_tax ? ' (included)' : ''}`, money(b.tax_amount)])
  totals.push(['Total', money(b.total)], ['Paid', money(b.amount_paid)])
  if (b.status === 'DUE') totals.push(['Left to pay', money(left)])
  const blocks: PdfBlock[] = [
    ...(s.billing_address ? [{ kind: 'text' as const, text: s.billing_address, muted: true }] : []),
    ...(s.gstin ? [{ kind: 'text' as const, text: `GSTIN ${s.gstin}`, muted: true }] : []),
    { kind: 'text', text: `Bill ${b.invoice_number} · ${day(b.issued_on)} · ${STATE[b.status] ?? b.status}${b.status === 'DUE' ? `, pay by ${day(b.due_on)}` : ''}` },
    { kind: 'text', text: `Bill to: ${s.member_name || 'Member'}${s.member_phone ? `, ${s.member_phone}` : ''}` },
    ...(s.invoice_header ? [{ kind: 'text' as const, text: s.invoice_header }] : []),
    {
      kind: 'table', columns: ['Item', 'Qty', 'Price', 'Amount'],
      rows: [...b.invoice_lines].sort((x, y) => x.position - y.position).map((l) => [
        `${l.description} (${KIND_LABEL[l.line_kind] ?? l.line_kind})${l.period_start && l.period_end ? `, ${day(l.period_start)} to ${day(l.period_end)}` : ''}`, l.quantity, money(l.unit_price), money(l.amount),
      ]),
    },
    { kind: 'table', columns: ['', ''], rows: totals },
    ...(b.notes ? [{ kind: 'text' as const, text: `Note: ${b.notes}` }] : []),
    ...(s.invoice_footer ? [{ kind: 'text' as const, text: s.invoice_footer, muted: true }] : []),
  ]
  return makePdf(s.business_name || gym.name || 'Bill', null, blocks, { logoUrl: gym.logo })
}

/** Saves the bill's PDF to the device. */
export async function downloadBill(b: BillWithLines) {
  const url = URL.createObjectURL(await billPdf(b))
  const a = document.createElement('a')
  a.href = url
  a.download = `${b.invoice_number}.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** Sends the bill by e-mail or any app: the phone's share sheet with the PDF (pick Gmail); on a PC the PDF downloads and a
 *  mail draft to the member opens, so the file can be attached. No e-mail leaves our server. */
export async function shareBill(b: BillWithLines, email?: string | null) {
  const s = (b.billing_snapshot ?? {}) as Snapshot
  const subject = `Bill ${b.invoice_number} from ${s.business_name || 'the gym'}`
  const body = `Hi ${s.member_name?.trim().split(/\s+/)[0] ?? ''}, your bill ${b.invoice_number} for ${money(b.total)} is attached.`
  const done = await shareOrDownload(await billPdf(b), `${b.invoice_number}.pdf`, { title: subject, text: body })
  if (done === 'downloaded' && email) window.open(`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, '_self')
  return done
}

/** Sends the bill to the member on WhatsApp: the phone's share sheet with the PDF (pick WhatsApp); on a PC the PDF downloads and
 *  WhatsApp opens on the member's number with a short note, so the file can be attached there. */
export async function sendBill(b: BillWithLines) {
  const s = (b.billing_snapshot ?? {}) as Snapshot
  const first = s.member_name?.trim().split(/\s+/)[0] ?? ''
  const left = Number(b.total) - Number(b.amount_paid)
  const text = `Hi ${first}, here is your bill ${b.invoice_number} from ${s.business_name || 'the gym'}: ${money(b.total)}${b.status === 'DUE' ? `, ${money(left)} left to pay by ${day(b.due_on)}` : b.status === 'PAID' ? ', paid. Thank you' : ''}.`
  const pdf = await billPdf(b)
  const done = await shareOrDownload(pdf, `${b.invoice_number}.pdf`, { title: `Bill ${b.invoice_number}`, text })
  if (done === 'downloaded') {
    const wa = waHref(s.member_phone, text)
    if (wa) window.open(wa, '_blank', 'noopener')
    toast({ tone: 'info', title: 'PDF saved', body: wa ? 'Attach it in the WhatsApp chat that opened.' : 'This member has no phone number saved, so no chat opened.' })
  }
  return done
}
