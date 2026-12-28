import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
const { billError, blockWords, planMoney, renewalBlock } = await import('./renewal')

const sub = (status: string, start_date = '2027-01-03') => ({ status, start_date })
const bill = (id: string, status: string, total: number, amount_paid: number, subscription_id: string | null = null) =>
  ({ id, status, total, amount_paid, invoice_lines: [{ subscription_id }] })

describe('renewing twice is blocked', () => {
  it('allows a first plan, even with an unpaid service bill', () => {
    expect(renewalBlock([], [bill('b', 'DUE', 500, 0)])).toBeNull()
    expect(renewalBlock([sub('CANCELLED')], [bill('b', 'DUE', 500, 0)])).toBeNull()
  })
  it('allows a renewal when nothing waits and nothing is owed', () => {
    expect(renewalBlock([sub('ACTIVE')], [bill('a', 'PAID', 1500, 1500), bill('v', 'VOID', 1500, 0)])).toBeNull()
  })
  it('stops on an unpaid bill, the oldest one first (bills come newest first)', () => {
    expect(renewalBlock([sub('ACTIVE')], [bill('new', 'DUE', 1000, 0), bill('old', 'DUE', 1500, 500)]))
      .toEqual({ why: 'bill', billId: 'old', amount: 1000, count: 2, total: 2000 })
  })
  it('stops while a plan waits to start, and names the day', () => {
    const b = renewalBlock([sub('ACTIVE'), sub('SCHEDULED', '2027-02-01'), sub('SCHEDULED', '2027-01-03')], [])
    expect(b).toEqual({ why: 'waiting', startsOn: '2027-01-03' })
    expect(blockWords(b!)).toBe('The next plan already starts on 3 Jan.')
  })
  it('puts an unpaid bill before a waiting plan', () => {
    expect(renewalBlock([sub('SCHEDULED')], [bill('b', 'DUE', 1500, 0)])?.why).toBe('bill')
  })
  it('says the server refusals in the same way', () => {
    expect(billError({ code: 'P0001', message: 'RENEWAL_WAITING' }, 'x')).toBe('The next plan is already waiting to start.')
    expect(billError({ code: 'P0001', message: 'BILL_UNPAID' }, 'x')).toBe('A bill is unpaid. Collect it before renewing.')
    expect(billError({ code: '22023', message: 'Pick an active plan' }, 'x')).toBe('Pick an active plan')
    expect(billError(new Error('boom'), 'x')).toBe('x')
  })
})

describe('what the plan card says about money', () => {
  it('keeps this plan apart from the other unpaid bills', () => {
    const bills = [bill('b2', 'DUE', 1000, 0), bill('b1', 'DUE', 1500, 0), bill('mine', 'PAID', 1500, 1500, 's1')]
    const m = planMoney(bills, 's1')
    expect(m).toMatchObject({ due: 0, others: { count: 2, amount: 2500 } })
    expect(m.bill?.id).toBe('mine')
    expect(m.toPay?.id).toBe('b1')
  })
  it('takes this plan’s own bill first while it is unpaid', () => {
    const m = planMoney([bill('mine', 'DUE', 1500, 500, 's1'), bill('old', 'DUE', 200, 0)], 's1')
    expect(m).toMatchObject({ due: 1000, others: { count: 1, amount: 200 } })
    expect(m.toPay?.id).toBe('mine')
  })
})
