import { beforeEach, describe, expect, it, vi } from 'vitest'
import { oldPasswordHint, passwordIsTemporary, wrongPasswordText } from '@/lib/supabase/passwordRpc'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@/lib/supabase/client', () => ({ supabase: { rpc } }))
const reply = (data: unknown, error: unknown = null) => rpc.mockReturnValue({ abortSignal: async () => ({ data, error }) })

beforeEach(() => { rpc.mockReset() })

describe('after a refused password', () => {
  it('says who changed it, only when the old one was typed', async () => {
    reply('RECEPTIONIST')
    expect(wrongPasswordText(await oldPasswordHint('a@b.c', 'old'))).toBe('Reception changed your password. Use the new one they gave you.')
    expect(rpc).toHaveBeenCalledWith('old_password_hint', { p_email: 'a@b.c', p_password: 'old' })
    reply('OWNER')
    expect(wrongPasswordText(await oldPasswordHint('a@b.c', 'old'))).toBe('The owner changed your password. Use the new one they gave you.')
  })
  it('otherwise the usual words, also when the hint cannot be read', async () => {
    reply(null)
    expect(wrongPasswordText(await oldPasswordHint('a@b.c', 'x'))).toBe('Email or password is incorrect.')
    reply(null, { message: 'no such function' })
    expect(await oldPasswordHint('a@b.c', 'x')).toBeNull()
    rpc.mockImplementation(() => { throw new TypeError('Failed to fetch') })
    expect(await oldPasswordHint('a@b.c', 'x')).toBeNull()
  })
})

describe('temporary password', () => {
  it('only a clear yes holds the app back', async () => {
    reply(true)
    expect(await passwordIsTemporary()).toBe(true)
    reply(null, { message: 'x' })
    expect(await passwordIsTemporary()).toBe(false)
    rpc.mockImplementation(() => { throw new TypeError('Failed to fetch') })
    expect(await passwordIsTemporary()).toBe(false)
  })
})
