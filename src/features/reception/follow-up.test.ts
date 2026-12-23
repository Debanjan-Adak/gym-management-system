import { expect, test } from 'vitest'
import { followUps } from './follow-up'

const plan = (id: string, end_date: string) => ({ member_user_id: id, member_name: id, member_phone: null, plan_name: 'Monthly', end_date })
const due = (id: string, invoice_number: string, balance: number, due_on: string) => ({ member_user_id: id, member_name: id, member_phone: null, invoice_id: `id-${invoice_number}`, invoice_number, balance, due_on })

test('a person who owes and whose plan is ending carries both facts in both lists', () => {
  const { plans, money } = followUps([plan('a', '2026-12-25')], [due('a', 'INV-1', 500, '2026-12-23')])
  for (const list of [plans, money]) {
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ owes: { amount: 500, billId: 'id-INV-1' }, plan: { endsOn: '2026-12-25' } })
  }
})

test('several bills add up, with the earliest day and no single bill to open', () => {
  const { plans, money } = followUps([], [due('a', 'INV-1', 500, '2026-12-30'), due('a', 'INV-2', 700, '2026-12-20')])
  expect(plans).toEqual([])
  expect(money[0].owes).toEqual({ amount: 1200, bills: ['INV-1', 'INV-2'], dueOn: '2026-12-20', billId: null })
})

test('each list has its own most urgent day first', () => {
  const { plans, money } = followUps([plan('c', '2026-12-29'), plan('b', '2026-12-24')], [due('c', 'INV-2', 5, '2026-12-22'), due('a', 'INV-1', 500, '2026-12-20')])
  expect(plans.map((r) => r.id)).toEqual(['b', 'c'])
  expect(money.map((r) => r.id)).toEqual(['a', 'c'])
})
