import { describe, expect, it } from 'vitest'
import { linkVerdict } from './linkSession'

const token = (sub: string) => `x.${btoa(JSON.stringify({ sub })).replace(/=+$/, '')}.y`
const at = (path: string) => new URL(`https://app.test${path}`)

describe('a login handed over in a link', () => {
  it('is taken on the password page when nobody is logged in', () => {
    expect(linkVerdict(at('/reset-password'), { access_token: token('them') }, null)).toBe('take')
  })
  it('is taken when it is the same person', () => {
    expect(linkVerdict(at('/reset-password'), { access_token: token('me') }, 'me')).toBe('take')
  })
  it('never replaces someone else who is logged in', () => {
    expect(linkVerdict(at('/reset-password'), { access_token: token('them') }, 'me')).toBe('other-person')
    expect(linkVerdict(at('/reset-password'), { access_token: 'junk' }, 'me')).toBe('other-person')
  })
  it('is ignored on every other page', () => {
    for (const path of ['/', '/login', '/member', '/reset-password-x', '/register/abc']) expect(linkVerdict(at(path), { access_token: token('them') }, null)).toBe('ignore')
  })
  it('lets the error of an expired link through on the password page', () => {
    expect(linkVerdict(at('/reset-password'), { error_description: 'expired' }, 'me')).toBe('take')
  })
  it('leaves a page with nothing in its address alone', () => {
    expect(linkVerdict(at('/reset-password'), {}, null)).toBe('ignore')
  })
})
