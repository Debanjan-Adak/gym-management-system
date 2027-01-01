import { describe, expect, it } from 'vitest'
import { cardSub, moneyLine, owedNames } from './plan-card'

const none = { count: 0, amount: 0 }

describe('the plan card shows one membership', () => {
  it('takes the running one over a coming or ended one', () => {
    expect(cardSub([{ status: 'SCHEDULED' }, { status: 'EXPIRED' }, { status: 'FROZEN' }])?.status).toBe('FROZEN')
    expect(cardSub([{ status: 'EXPIRED' }, { status: 'SCHEDULED' }])?.status).toBe('SCHEDULED')
  })
  it('shows nothing for cancelled plans only', () => {
    expect(cardSub([{ status: 'CANCELLED' }])).toBeUndefined()
  })
})

describe('one money statement', () => {
  it('adds the plan and the other bills into one figure', () => {
    expect(moneyLine({ due: 1000, others: { count: 3, amount: 9250 }, paid: 500, price: 1500 }))
      .toEqual({ kind: 'owed', amount: 10250, line: '₹1,000 for this plan, ₹9,250 on 3 other bills' })
  })
  it('says where the money is owed when it is all in one place', () => {
    expect(moneyLine({ due: 1000, others: none, paid: 500, price: 1500 })).toEqual({ kind: 'owed', amount: 1000, line: 'Due on this plan' })
    expect(moneyLine({ due: 0, others: { count: 1, amount: 4000 }, paid: 1500, price: 1500 })).toEqual({ kind: 'owed', amount: 4000, line: 'Due on 1 other bill' })
  })
  it('names what is owed when the plan itself is paid', () => {
    expect(moneyLine({ due: 0, others: { count: 1, amount: 650, names: ['Diet consultation'] }, paid: 1500, price: 1500 }))
      .toEqual({ kind: 'owed', amount: 650, line: '₹650 due for Diet consultation' })
    expect(moneyLine({ due: 0, others: { count: 3, amount: 3650, names: ['Diet consultation', 'Towel', 'Locker'] }, paid: 1500, price: 1500 }))
      .toEqual({ kind: 'owed', amount: 3650, line: '₹3,650 due for Diet consultation and 2 more' })
  })
  it('takes the names from the other unpaid bills, the oldest first (the one Collect takes)', () => {
    const bill = (id: string, status: string, description: string) => ({ id, status, invoice_lines: [{ position: 1, line_kind: 'CUSTOM', description, quantity: 1, period_start: null, period_end: null }] })
    expect(owedNames([bill('c', 'DUE', 'Towel'), bill('plan', 'DUE', 'Monthly'), bill('v', 'VOID', 'Locker'), bill('a', 'DUE', 'Diet consultation')], 'plan'))
      .toEqual(['Diet consultation', 'Towel'])
  })
  it('says what was paid when nothing is owed', () => {
    expect(moneyLine({ due: 0, others: none, paid: 1500, price: 1500 })).toEqual({ kind: 'paid', amount: 1500 })
  })
  it('falls back to the price without a bill, and to nothing without a price', () => {
    expect(moneyLine({ due: 0, others: none, paid: null, price: 1500 })).toEqual({ kind: 'price', amount: 1500 })
    expect(moneyLine({ due: 0, others: none, paid: null, price: null })).toBeNull()
  })
})
