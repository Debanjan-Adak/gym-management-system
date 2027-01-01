import { describe, expect, it } from 'vitest'
import { billState, billTitle, lineLength, lineName, lineNote, type BillLine } from '@/features/staff/bill-lines'

const line = (over: Partial<BillLine>): BillLine => ({
  line_kind: 'MEMBERSHIP', description: 'Monthly (30 days)', quantity: 1, period_start: '2027-01-05', period_end: '2027-02-03', ...over,
})

describe('what stands in place of a quantity on a bill line', () => {
  it('gives a membership or PT line its length in days, both ends counted', () => {
    expect(lineLength(line({}))).toBe('30 days')
    expect(lineNote(line({ line_kind: 'PERSONAL_TRAINING', period_end: '2027-01-05' }))).toBe('1 day')
  })
  it('counts a trainer’s monthly fee in months', () => {
    expect(lineLength(line({ line_kind: 'PERSONAL_TRAINING', trainer_client_id: 't', service_plan_id: null, quantity: 3 }))).toBe('3 months')
  })
  it('shows a quantity only for custom items and services with more than one', () => {
    const svc = { line_kind: 'SERVICE', period_start: null, period_end: null }
    expect(lineNote(line({ ...svc }))).toBe('')
    expect(lineNote(line({ ...svc, quantity: 2 }))).toBe('Qty 2')
    expect(lineNote(line({ ...svc, line_kind: 'CUSTOM', quantity: 4 }))).toBe('Qty 4')
  })
  it('does not say the length twice', () => {
    expect(lineName(line({}))).toBe('Monthly')
    expect(lineName(line({ line_kind: 'CUSTOM', description: 'Locker (30 days)', period_start: null, period_end: null }))).toBe('Locker (30 days)')
  })
})

describe('a bill in words', () => {
  it('never calls a part-paid bill Paid', () => {
    expect(billState({ status: 'DUE', total: 1500, amount_paid: 850 })).toBe('Part paid')
    expect(billState({ status: 'DUE', total: 1500, amount_paid: 0 })).toBe('Due')
    expect(billState({ status: 'PAID', total: 1500, amount_paid: 1500 })).toBe('Paid')
    expect(billState({ status: 'VOID', total: 1500, amount_paid: 0 })).toBe('Void')
  })
  it('is titled by what is on it', () => {
    expect(billTitle([line({})])).toBe('Monthly')
    expect(billTitle([line({ position: 2, line_kind: 'CUSTOM', description: 'Towel' }), line({ position: 1 })])).toBe('Monthly and 1 more')
    expect(billTitle([])).toBe('Bill')
  })
})
