import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
import { queryClient } from '@/lib/query-client'
import { billText, sendBill } from '@/features/staff/bill-share'
import type { BillWithLines } from '@/features/staff/billing-api'

const bill = {
  id: 'b1', invoice_number: 'INV-1', member_user_id: 'm2', status: 'DUE', total: 1500, amount_paid: 500, due_on: '2026-12-30',
  invoice_lines: [{ position: 1, description: 'Monthly', amount: 1500, period_start: null, period_end: null }],
  billing_snapshot: { business_name: 'Test Gym', member_name: 'Diya Shah', member_phone: '+919876543299' },
} as unknown as BillWithLines

describe('sendBill', () => {
  const open = vi.fn(() => ({ opener: {} }))
  beforeEach(() => { open.mockClear(); vi.stubGlobal('window', { open, matchMedia: () => ({ matches: false }), location: { href: '' }, setTimeout, clearTimeout }) })
  afterEach(() => { queryClient.clear(); vi.unstubAllGlobals() })
  const url = () => decodeURIComponent((open.mock.calls[0] as unknown as [string])[0])

  it('opens the chat of the member the bill belongs to, on the number saved now', () => {
    queryClient.setQueryData(['staff', 'directory', false], [
      { user_id: 'm1', full_name: 'Aarav Mehta', phone: '+919876543210' }, { user_id: 'm2', full_name: 'Diya Shah', phone: '+919876543211' },
    ])
    void sendBill(bill)
    expect(open).toHaveBeenCalledTimes(1) // at once, before anything is waited for
    expect(url()).toContain('wa.me/919876543211?text=Hi Diya')
  })
  it('uses the number on the bill when the list of members is not loaded', () => {
    void sendBill(bill)
    expect(url()).toContain('wa.me/919876543299')
  })
  it('never opens a chat without a number', () => {
    void sendBill({ ...bill, billing_snapshot: {} } as BillWithLines)
    expect(open).not.toHaveBeenCalled()
  })
  it('writes out what is left to pay', () => {
    expect(billText(bill, 'Diya Shah')).toMatch(/Left to pay: .*1,000 by 30 Dec 2026/)
  })
})
