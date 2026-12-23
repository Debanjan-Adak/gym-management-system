import { expect, test } from 'vitest'
import { followUps } from './follow-up'

const plan = (id: string, end_date: string) => ({ member_user_id: id, member_name: id, member_phone: null, plan_name: 'Monthly', end_date })
const due = (id: string, invoice_number: string, balance: number, due_on: string) => ({ member_user_id: id, member_name: id, member_phone: null, invoice_number, balance, due_on })

test('a person who owes and whose plan is ending is one row', () => {
  const rows = followUps([plan('a', '2026-12-25')], [due('a', 'INV-1', 500, '2026-12-23')])
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ owes: { amount: 500 }, plan: { endsOn: '2026-12-25' } })
})

test('several bills add up, with the earliest day', () => {
  const [row] = followUps([], [due('a', 'INV-1', 500, '2026-12-30'), due('a', 'INV-2', 700, '2026-12-20')])
  expect(row.owes).toEqual({ amount: 1200, bills: ['INV-1', 'INV-2'], dueOn: '2026-12-20' })
})

test('the most urgent person is first', () => {
  const rows = followUps([plan('b', '2026-12-24'), plan('c', '2026-12-29')], [due('a', 'INV-1', 500, '2026-12-20'), due('c', 'INV-2', 5, '2026-12-22')])
  expect(rows.map((r) => r.id)).toEqual(['a', 'c', 'b'])
})
