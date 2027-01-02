import { describe, expect, it } from 'vitest'
import { passwordProblem, plain } from './plain-error'

describe('plain', () => {
  it('keeps what a person can act on', () => {
    for (const s of ['That is more than what is left to pay', 'Enter a 10-digit mobile number', 'Only 3 classes left', 'Fingerprint ID must be a number from 0 to 999', 'You already added your weight this week. Try again on Monday.', 'Application was already reviewed', 'Only JPEG, PNG or WebP photos', 'No connection', 'You were logged out. Log in again.']) expect(plain(s, 'x')).toBe(s)
  })
  it('hides what only a programmer can use', () => {
    for (const s of ['Insufficient permissions', 'Not authorized', 'An idempotency key is required', 'BILL_UNPAID', 'bad data', 'Photo path is not valid', 'Invalid request ID or decision', 'Method not allowed', 'device_inactive', 'duplicate key value violates unique constraint "x"', 'Invalid session', null, '']) expect(plain(s, 'x')).toBe('x')
  })
})

it('words a refused password without the server text', () => {
  expect(passwordProblem({ code: 'weak_password', message: 'Password should contain abcdef…' })).toMatch(/12 or more/)
  expect(passwordProblem({ message: 'Current password required when setting new password.' })).toBe('The current password is not right.')
  expect(passwordProblem({ code: 'unexpected_failure', message: 'pq: boom' })).toBe('Couldn’t save your password. Try again.')
})
