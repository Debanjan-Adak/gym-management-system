import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))
const { actionError } = await import('./staff-api')

describe('what a failed action says', () => {
  it('passes on the sentences the database wrote for people', () => {
    expect(actionError({ code: '22023', message: 'Pick an active plan' }, 'x')).toBe('Pick an active plan')
    expect(actionError({ code: 'P0001', message: 'You already added your weight this week. Try again on Monday.' }, 'x')).toContain('already added')
  })
  it.each([
    { code: '23505', message: 'duplicate key value violates unique constraint "payments_pkey"' },
    { code: '42501', message: 'new row violates row-level security policy for table "complaints"' },
    { code: '', message: 'TypeError: Failed to fetch' },
    new Error('relation "public.secret" does not exist'),
    null,
  ])('hides anything else: %o', (e) => {
    expect(actionError(e, "Couldn't save. Try again.")).toBe("Couldn't save. Try again.")
  })
})
