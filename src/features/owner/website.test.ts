import { describe, expect, it } from 'vitest'
import { toWebsite } from './website'

describe('toWebsite', () => {
  it('keeps a full address and empty', () => {
    expect(toWebsite(' https://gym.in/a ')).toBe('https://gym.in/a')
    expect(toWebsite('http://gym.in')).toBe('http://gym.in')
    expect(toWebsite('  ')).toBe('')
  })
  it('adds https and reads a bare @name as Instagram', () => {
    expect(toWebsite('instagram.com/x')).toBe('https://instagram.com/x')
    expect(toWebsite('www.gym.co.in')).toBe('https://www.gym.co.in')
    expect(toWebsite('@my_gym.pune')).toBe('https://instagram.com/my_gym.pune')
  })
  it('refuses what is not an address', () => {
    for (const bad of ['gym', '@', '@my gym', 'my gym.com', 'me@gym.com', 'ftp://gym.com', 'https://', 'gym.', 'mailto:me@gym.com']) expect(toWebsite(bad), bad).toBeNull()
  })
})
