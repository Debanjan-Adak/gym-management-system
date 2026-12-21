import { describe, expect, it } from 'vitest'
import { normalizeIndianPhone, telHref, waHref } from '@/lib/contact'
import { formatDays } from '@/lib/format'

describe('contact helpers', () => {
  it('normalises Indian numbers', () => {
    expect(normalizeIndianPhone('098765 43210')).toBe(normalizeIndianPhone('+91 98765-43210'))
    expect(normalizeIndianPhone('abc')).toBeNull()
    expect(normalizeIndianPhone(null)).toBeNull()
  })
  it('builds links only for valid numbers', () => {
    expect(telHref('98765 43210')).toMatch(/^tel:/)
    expect(waHref('98765 43210')).toMatch(/wa\.me/)
    expect(waHref('')).toBeNull()
  })
  it('pluralises days', () => {
    expect(formatDays(1)).toBe('1 day')
    expect(formatDays(3)).toBe('3 days')
  })
})
