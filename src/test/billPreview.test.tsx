import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
vi.mock('@/features/public/api', () => ({ useGymProfile: () => ({ data: null }), billLogoUrl: () => '' }))
vi.mock('@/features/staff/billing-api', () => ({
  METHODS: [{ value: 'UPI', label: 'UPI' }],
  useBillingSettings: () => ({ data: null }),
  useInvoice: (id?: string) => ({ isPending: !id, data: id ? { payments: [{ id: 'p1', amount: 850, payment_method: 'UPI', paid_at: '2027-01-05T10:00:00+05:30', provider_reference: null }] } : undefined }),
}))
import { BillPreview } from '@/features/staff/BillPreview'
import type { BillWithLines } from '@/features/staff/billing-api'

const bill = {
  id: 'b1', invoice_number: 'INV-1', status: 'DUE', total: 1500, amount_paid: 850, subtotal: 1500, discount_amount: 0, tax_amount: 0, tax_percent: 0, tax_label: 'GST',
  prices_include_tax: true, issued_on: '2027-01-05', due_on: '2027-01-10', notes: null, billing_snapshot: {},
  invoice_lines: [{ position: 1, line_kind: 'MEMBERSHIP', description: 'Monthly (30 days)', quantity: 1, unit_price: 1500, discount_amount: 0, amount: 1500, period_start: '2027-01-05', period_end: '2027-02-03' }],
} as unknown as BillWithLines

describe('the bill on screen', () => {
  const html = renderToStaticMarkup(<BillPreview bill={bill} />)
  const text = html.replace(/<[^>]+>/g, '\n').replace(/\n+/g, '\n')
  it('lists the part payments before what is paid and left', () => {
    expect(text).toMatch(/Payments[\s\S]*5 Jan[^\n]*UPI[\s\S]*₹850[\s\S]*\nPaid\n[\s\S]*Left to pay[\s\S]*₹650/)
  })
  it('says part paid, and how long the plan is instead of a quantity', () => {
    expect(text).toContain('Part paid')
    expect(text).toContain('30 days')
    expect(text).not.toContain('Qty')
  })
})
