import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
const { queryClient } = await import('@/lib/query-client')
const { BUILTINS, bodyError, fill, loginLines, templatesQuery } = await import('./templates')
const { birthdayText, dueText, planText } = await import('./wa-text')

describe('ready-made messages', () => {
  it('fills the fields for one person', () => {
    expect(fill('Hi {name}, {plan} ends {end_date} at {gym}: {amount}', { name: 'Asha', plan: 'Monthly', end_date: '3 Jan', amount: '₹500', gym: 'Iron' }))
      .toEqual({ text: 'Hi Asha, Monthly ends 3 Jan at Iron: ₹500', missing: [] })
  })
  it('names what a person has no value for', () => {
    expect(fill('{amount} is due by {end_date}', {}).missing).toEqual(['amount', 'end_date'])
  })
  it.each(['Hi {Name}', 'Hi { name }', 'Pay {bill}', '{}'])('refuses an unknown field: %s', (body) => {
    expect(bodyError(body)).toMatch(/is not one of the fields/)
  })
  it('refuses nothing at all and more than 1000 characters', () => {
    expect(bodyError('  ')).toBe('Write the message first.')
    expect(bodyError('a'.repeat(1001))).toBe('Keep it to 1000 characters.')
    expect(bodyError('a'.repeat(1000))).toBeNull()
  })
  it('ships originals that pass its own check', () => {
    for (const b of BUILTINS) expect(bodyError(b.body)).toBeNull()
  })
  it('keeps the login lines out of every template and writes them in code', () => {
    expect(BUILTINS.some((b) => /password/i.test(b.body))).toBe(false)
    expect(loginLines('https://app', 'a@b.in', 'Kx7m-p2Qr')).toContain('Temporary password: Kx7m-p2Qr')
  })
  it('uses the gym’s own words on the quick WhatsApp buttons too', () => {
    expect(planText('Asha Rao', 'Monthly', 3, 'Iron')).toContain('ends in 3 days')
    queryClient.setQueryData(templatesQuery.queryKey, [
      { id: '1', name: 'Plan ending soon', body: '{name}: {plan} till {end_date}', kind: 'REMINDER', key: 'ending' },
      { id: '2', name: 'Payment due', body: '{name} owes {amount}', kind: 'REMINDER', key: 'due' },
      { id: '3', name: 'Birthday', body: 'HBD {name}, {gym}', kind: 'REMINDER', key: 'birthday' },
    ])
    expect(planText('Asha Rao', 'Monthly', 3, 'Iron')).toMatch(/^Asha: Monthly till \d{1,2} \w+ \d{4}\n– Iron$/)
    expect(planText('Asha Rao', 'Monthly', -3, 'Iron')).toContain('has ended')
    expect(dueText('Asha Rao', 500, 'INV-1', '3 Jan', 'Iron')).toBe('Asha owes ₹500\n– Iron')
    expect(birthdayText('Asha Rao', 'Iron')).toBe('HBD Asha, Iron')
    queryClient.clear()
  })
})
