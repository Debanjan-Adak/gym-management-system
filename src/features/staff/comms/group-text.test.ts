import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
const { groupText, WISHES, REMINDERS } = await import('./templates')

describe('a message for a WhatsApp group', () => {
  it('greets everyone and carries the gym’s name', () => {
    expect(groupText({ audience: 'active', body: 'Happy Diwali, {name}! – {gym}' }, 'Iron')).toBe('Happy Diwali, everyone! – Iron')
    expect(groupText({ audience: 'any', body: 'Closed early today.' }, 'Iron')).toBe('Closed early today.\n– Iron')
  })
  it('never puts one person’s plan or money into a group', () => {
    expect(groupText({ audience: 'any', body: '{amount} is due' }, 'Iron')).toBeNull()
    expect(groupText({ audience: 'any', body: 'Your {plan} ends {end_date}' }, 'Iron')).toBeNull()
    for (const r of REMINDERS) expect(groupText(r, 'Iron')).toBeNull()
  })
  it('works for every wish', () => {
    for (const w of WISHES) expect(groupText(w, 'Iron')).not.toMatch(/[{}]/)
  })
})
