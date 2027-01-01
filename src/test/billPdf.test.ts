import { describe, expect, it, vi } from 'vitest'

const { make } = vi.hoisted(() => ({ make: vi.fn(async () => new Blob()) }))
vi.mock('@/lib/pdf', () => ({ makePdf: make }))
vi.mock('@/lib/supabase/client', () => {
  const chain = (data: unknown) => { const q: Record<string, unknown> = {}; for (const m of ['select', 'eq', 'order']) q[m] = () => q; q.maybeSingle = async () => ({ data: null }); q.then = (ok: (v: unknown) => unknown) => ok({ data, error: null }); return q }
  return { supabase: { from: (t: string) => chain(t === 'payments' ? [{ id: 'p1', amount: 850, payment_method: 'UPI', paid_at: '2027-01-05T10:00:00+05:30', provider_reference: null }] : null) } }
})
import { billPdf } from '@/features/staff/bill-share'
import type { BillWithLines } from '@/features/staff/billing-api'

describe('the bill PDF', () => {
  it('lists the payments between the total and what is paid and left, with the wordmark asked for', async () => {
    await billPdf({
      id: 'b1', invoice_number: 'INV-1', status: 'DUE', total: 1500, amount_paid: 850, subtotal: 1500, discount_amount: 0, tax_percent: 0, issued_on: '2027-01-05', due_on: '2027-01-10', billing_snapshot: {},
      invoice_lines: [{ position: 1, line_kind: 'CUSTOM', description: 'Towel', quantity: 2, unit_price: 750, amount: 1500, period_start: null, period_end: null }],
    } as unknown as BillWithLines)
    const [, , blocks, opts] = make.mock.calls[0] as unknown as [string, null, { kind: string; text?: string; title?: string; rows?: unknown[][] }[], object]
    expect(opts).toMatchObject({ wordmark: true })
    expect(blocks[0].text).toContain('Part paid: ₹850 of ₹1,500, ₹650 left')
    const tables = blocks.filter((b) => b.kind === 'table')
    expect(tables[0].rows).toEqual([['Towel (Other item), Qty 2', '₹750', '₹1,500']])
    expect(tables[2].title).toBe('Payments')
    expect(tables[2].rows).toEqual([['5 Jan 2027', 'UPI', '₹850']])
    expect(tables[3].rows).toEqual([['Paid', '₹850'], ['Left to pay', '₹650']])
  })
})
