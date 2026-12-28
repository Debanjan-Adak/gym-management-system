import { describe, expect, it } from 'vitest'
import { tagServerFault, troubleOf } from '@/lib/trouble'

describe('what went wrong', () => {
  it.each([
    [new TypeError('Failed to fetch')],
    [{ message: 'TypeError: Failed to fetch', code: '' }],
    [{ name: 'AuthRetryableFetchError', status: 503, message: '' }],
    [{ status: 500 }],
    [{ message: 'x', code: 'HTTP_502' }],
    [{ message: 'x', code: 'PGRST002' }],
    [{ message: 'x', code: '57P01' }],
    [{ name: 'FunctionsHttpError', context: { status: 503 } }],
    [{ name: 'StorageApiError', statusCode: '500' }],
    [new Error('Currently unavailable. Your records are safe. Try again.')],
  ])('the server cannot be reached or failed: %o', (e) => expect(troubleOf(e, true)).toBe('unavailable'))

  it('with the phone offline it is the connection', () => {
    expect(troubleOf(new TypeError('Failed to fetch'), false)).toBe('offline')
    expect(troubleOf(new Error('No connection'), false)).toBe('offline')
    expect(troubleOf({ name: 'AuthRetryableFetchError', status: 0 }, false)).toBe('offline')
  })

  it.each([[null], [{ code: 'P0001', message: 'BILL_UNPAID' }], [{ code: '42501', message: 'row-level security' }], [{ status: 401 }], [new Error('Enter a name')]])('an answer is neither: %o', (e) => expect(troubleOf(e, true)).toBe('other'))

  it('a failed table read carries its status in the error code', async () => {
    const res = await tagServerFault(new Response('<!DOCTYPE html>', { status: 502 }))
    expect(res.status).toBe(502)
    expect(await res.json()).toMatchObject({ code: 'HTTP_502' })
    const fine = new Response('{}', { status: 400 })
    expect(await tagServerFault(fine)).toBe(fine)
  })
})
