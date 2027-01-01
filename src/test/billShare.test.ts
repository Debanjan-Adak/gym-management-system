import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
vi.mock('@/lib/share', () => ({ saveFile: vi.fn() }))
vi.mock('@/lib/toast', () => ({ toast: vi.fn() }))
import { queryClient } from '@/lib/query-client'
import { saveFile } from '@/lib/share'
import { toast } from '@/lib/toast'
import { billText, sendPdf } from '@/features/staff/bill-share'
import type { BillWithLines } from '@/features/staff/billing-api'

const bill = {
  id: 'b1', invoice_number: 'INV-1', member_user_id: 'm2', status: 'DUE', total: 1500, amount_paid: 500, due_on: '2026-12-30',
  invoice_lines: [{ position: 1, description: 'Monthly', amount: 1500, period_start: null, period_end: null }],
  billing_snapshot: { business_name: 'Test Gym', member_name: 'Diya Shah', member_phone: '+919876543299' },
} as unknown as BillWithLines
const bare = { ...bill, billing_snapshot: {} } as BillWithLines
const pdf = new Blob(['%PDF'], { type: 'application/pdf' })

describe('sending a ready bill PDF', () => {
  const open = vi.fn(() => ({ opener: {} }))
  const share = vi.fn(async () => {})
  const phone = (nav: object) => vi.stubGlobal('navigator', nav)
  beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal('window', { open, location: { href: '' } }) })
  afterEach(() => { queryClient.clear(); vi.unstubAllGlobals() })
  const url = () => decodeURIComponent((open.mock.calls[0] as unknown as [string])[0])

  it('hands the file to the share sheet inside the tap, before anything is waited for', () => {
    phone({ canShare: () => true, share })
    void sendPdf(pdf, bare, 'Transform 360 Xtrem')
    expect(share).toHaveBeenCalledTimes(1)
    const [{ files, title }] = share.mock.calls[0] as unknown as [{ files: File[]; title: string }]
    expect(files[0].name).toBe('INV-1.pdf')
    expect(title).toBe('Transform 360 Xtrem bill INV-1')
    expect(open).not.toHaveBeenCalled()
  })
  it('treats a closed share sheet as nothing happening', async () => {
    phone({ canShare: () => true, share: async () => { throw new DOMException('no', 'AbortError') } })
    await sendPdf(pdf, bill)
    expect(saveFile).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })
  it('saves the file and says so when sharing fails', async () => {
    phone({ canShare: () => true, share: async () => { throw new Error('denied') } })
    await sendPdf(pdf, bill)
    expect(saveFile).toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ tone: 'bad' }))
  })
  it('without file sharing saves it and opens the member’s own chat, on the number saved now', async () => {
    phone({})
    queryClient.setQueryData(['staff', 'directory', false], [{ user_id: 'm2', full_name: 'Diya Shah', phone: '+919876543211' }])
    await sendPdf(pdf, bill)
    expect(saveFile).toHaveBeenCalledWith(pdf, 'INV-1.pdf')
    expect(url()).toContain('wa.me/919876543211?text=Hi Diya')
  })
  it('never opens a chat without a number', async () => {
    phone({})
    await sendPdf(pdf, bare)
    expect(open).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ tone: 'info' }))
  })
  it('names the gym: the bill’s business name, then the public profile’s, then “the gym”', () => {
    expect(billText(bill, 'Diya', 'Profile Gym')).toContain('from Test Gym.')
    expect(billText(bare, 'Diya', 'Transform 360 Xtrem')).toContain('from Transform 360 Xtrem.')
    expect(billText(bare, 'Diya')).toContain('from the gym.')
  })
  it('writes a part-paid bill as part paid, never as paid with something due', () => {
    expect(billText(bill, 'Diya Shah')).toContain('Part paid: ₹500 of ₹1,500\n₹1,000 left, pay by 30 Dec 2026')
  })
  it('gives a plan line its length, not a quantity', () => {
    const line = { position: 1, line_kind: 'MEMBERSHIP', description: 'Monthly (30 days)', quantity: 1, amount: 1500, period_start: '2026-12-01', period_end: '2026-12-30' }
    expect(billText({ ...bill, invoice_lines: [line] } as unknown as BillWithLines)).toContain('Monthly, 30 days, 1 Dec 2026 to 30 Dec 2026: ₹1,500')
  })
  it('writes out what is left to pay, under the gym’s own opening line', () => {
    expect(billText({ ...bill, amount_paid: 0 }, 'Diya Shah')).toMatch(/Left to pay: .*1,500 by 30 Dec 2026/)
    queryClient.setQueryData(['staff', 'templates'], [{ id: '1', name: 'Bill', body: '{name}, your {plan} bill', kind: 'BILL', key: 'bill' }])
    expect(billText(bill, 'Diya Shah')).toMatch(/^Diya, your Monthly bill\n– Test Gym\n\nBill INV-1\n/)
  })
})
