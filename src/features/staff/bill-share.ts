import { openWhatsApp, waHref } from '@/lib/contact'
import { formatINR } from '@/lib/format'
import { makePdf, type PdfBlock } from '@/lib/pdf'
import { billLogoUrl } from '@/features/public/api'
import { queryClient } from '@/lib/query-client'
import { saveFile } from '@/lib/share'
import { supabase } from '@/lib/supabase/client'
import { toast } from '@/lib/toast'
import { fetchBillPayments, KIND_LABEL, METHODS, type BillWithLines } from './billing-api'
import { isPartPaid, leftWords, lineName, lineNote, partPaidWords } from './bill-lines'
import { fill, gymName, savedBody, signed } from './comms/templates'
import type { DirectoryRow } from './members-api'

// The gym and member details are the ones saved on the bill when it was made (billing_snapshot), as on the print page.
type Snapshot = Partial<Record<'business_name' | 'billing_address' | 'gstin' | 'invoice_header' | 'invoice_footer' | 'member_name' | 'member_phone', string | null>>

const day = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const money = (n: number | string) => formatINR(Number(n))
const STATE: Record<string, string> = { PAID: 'Paid', DUE: 'Due', VOID: 'Void' }

/** The gym's logo link and name from its public profile (the name is used when the bill settings have none). */
async function gymProfile() {
  const { data } = await supabase.from('gym_public_profile').select('logo_path, gym_name, updated_at').maybeSingle()
  return { logo: billLogoUrl(data), name: data?.gym_name ?? null }
}

/** The bill as an A4 PDF: gym, bill to, the lines, the totals, each payment and what is left to pay. */
export async function billPdf(b: BillWithLines) {
  const s = (b.billing_snapshot ?? {}) as Snapshot
  const gym = await gymProfile().catch(() => ({ logo: billLogoUrl(null), name: null }))
  const tax = Number(b.tax_percent)
  const left = Number(b.total) - Number(b.amount_paid)
  const paid = Number(b.amount_paid) > 0 ? await fetchBillPayments(b.id) : []
  const totals: (string | number)[][] = [['Price', money(b.subtotal)]]
  if (Number(b.discount_amount) > 0) totals.push(['Discount', `- ${money(b.discount_amount)}`])
  if (tax > 0) totals.push([`${b.tax_label} ${tax}%${b.prices_include_tax ? ' (included)' : ''}`, money(b.tax_amount)])
  totals.push(['Total', money(b.total)])
  const balance: (string | number)[][] = [['Paid', money(b.amount_paid)]]
  if (b.status === 'DUE') balance.push(['Left to pay', money(left)])
  const blocks: PdfBlock[] = [
    ...(s.billing_address ? [{ kind: 'text' as const, text: s.billing_address, muted: true }] : []),
    ...(s.gstin ? [{ kind: 'text' as const, text: `GSTIN ${s.gstin}`, muted: true }] : []),
    { kind: 'text', text: `Bill ${b.invoice_number} · ${day(b.issued_on)} · ${isPartPaid(b) ? `${partPaidWords(b)}, ${leftWords(b)}` : STATE[b.status] ?? b.status}${b.status === 'DUE' ? `, pay by ${day(b.due_on)}` : ''}` },
    { kind: 'text', text: `Bill to: ${s.member_name || 'Member'}${s.member_phone ? `, ${s.member_phone}` : ''}` },
    ...(s.invoice_header ? [{ kind: 'text' as const, text: s.invoice_header }] : []),
    {
      kind: 'table', columns: ['Item', 'Price', 'Amount'],
      rows: [...b.invoice_lines].sort((x, y) => x.position - y.position).map((l) => [
        [`${lineName(l)} (${KIND_LABEL[l.line_kind] ?? l.line_kind})`, ...span(l)].join(', '), money(l.unit_price), money(l.amount),
      ]),
    },
    ...(paid.length ? [
      { kind: 'table' as const, columns: ['', ''], rows: totals },
      {
        kind: 'table' as const, title: 'Payments', columns: ['Date', 'Method', 'Amount'],
        rows: paid.map((p) => [p.paid_at ? day(p.paid_at) : '', [METHODS.find((m) => m.value === p.payment_method)?.label ?? p.payment_method, p.provider_reference].filter(Boolean).join(', '), money(p.amount)]),
      },
      { kind: 'table' as const, columns: ['', ''], rows: balance },
    ] : [{ kind: 'table' as const, columns: ['', ''], rows: [...totals, ...balance] }]),
    ...(b.notes ? [{ kind: 'text' as const, text: `Note: ${b.notes}` }] : []),
    ...(s.invoice_footer ? [{ kind: 'text' as const, text: s.invoice_footer, muted: true }] : []),
  ]
  return makePdf(gymName(s.business_name, gym.name), null, blocks, { logoUrl: gym.logo, wordmark: true })
}

/** A line's length or quantity, then its dates, as the message and the PDF say them. */
const span = (l: BillWithLines['invoice_lines'][number]) => [lineNote(l), l.period_start && l.period_end ? `${day(l.period_start)} to ${day(l.period_end)}` : ''].filter(Boolean)

/** Saves the bill's PDF to the device. */
export async function downloadBill(b: BillWithLines) {
  try {
    saveFile(await billPdf(b), `${b.invoice_number}.pdf`)
  } catch {
    toast({ tone: 'bad', title: 'Couldn’t make the PDF', body: 'Try again, or print the bill.' })
  }
}

/** The bill written out as a message: the gym's own opening line, what was bought, the total, and what is left to pay. */
export function billText(b: BillWithLines, name?: string | null, profileName?: string | null) {
  const snap = (b.billing_snapshot ?? {}) as Snapshot
  const left = Number(b.total) - Number(b.amount_paid)
  const lines = [...b.invoice_lines].sort((x, y) => x.position - y.position)
  const gym = gymName(snap.business_name, profileName)
  const open = fill(savedBody('bill'), {
    name: name?.trim().split(/\s+/)[0], gym, amount: money(b.total), plan: lines[0]?.description,
    end_date: lines[0]?.period_end ? day(lines[0].period_end) : undefined,
  }).text
  return [
    signed(open, gym),
    '',
    `Bill ${b.invoice_number}`,
    ...lines.map((l) => `${[lineName(l), ...span(l)].join(', ')}: ${money(l.amount)}`),
    '',
    `Total: ${money(b.total)}`,
    ...(isPartPaid(b) ? [partPaidWords(b), `${leftWords(b)}, pay by ${day(b.due_on)}`]
      : b.status === 'DUE' ? [`Paid: ${money(b.amount_paid)}`, `Left to pay: ${money(left)} by ${day(b.due_on)}`] : b.status === 'PAID' ? ['Paid in full. Thank you.'] : []),
  ].join('\n')
}

/** Sends a bill's ready PDF. Call it straight from a tap: phones only open the share sheet for a fresh one, so nothing is
 *  waited for before navigator.share. Without file sharing the PDF downloads and the member's own chat opens with the text.
 *  Never rejects. */
export async function sendPdf(pdf: Blob, b: BillWithLines, profileName?: string | null) {
  const s = (b.billing_snapshot ?? {}) as Snapshot
  const member = queryClient.getQueryData<DirectoryRow[]>(['staff', 'directory', false])?.find((m) => m.user_id === b.member_user_id)
  const name = member?.full_name || s.member_name
  const text = billText(b, name, profileName)
  const file = new File([pdf], `${b.invoice_number}.pdf`, { type: 'application/pdf' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: `${gymName(s.business_name, profileName)} bill ${b.invoice_number}`, text })
    } catch (e) {
      if ((e as { name?: string } | null)?.name === 'AbortError') return // the share sheet was closed
      saveFile(pdf, file.name)
      toast({ tone: 'bad', title: 'Couldn’t share the PDF', body: 'It is saved on this device. Attach it in WhatsApp.' })
    }
    return
  }
  const wa = waHref(member?.phone, text) ?? waHref(s.member_phone, text)
  if (wa) openWhatsApp(wa)
  saveFile(pdf, file.name)
  toast(wa ? { tone: 'done', title: 'PDF saved', body: 'Attach it in the chat that opened.' }
    : { tone: 'info', title: 'PDF saved', body: `No phone number saved for ${name || 'this member'}.` })
}
