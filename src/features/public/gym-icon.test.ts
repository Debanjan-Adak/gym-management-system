import { expect, test } from 'vitest'
import { gymIconUrl } from './api'

test('a gym with no uploaded logo shows its built-in icon', () => {
  expect(gymIconUrl({ logo_path: null, updated_at: '2026-12-27' })).toBe('/icons/transform-circle.png')
})

test('nothing shows until the profile is known, so the built-in icon never flashes before an uploaded one', () => {
  expect(gymIconUrl(undefined)).toBeNull()
})

test('an uploaded logo wins over the built-in icon', () => {
  expect(gymIconUrl({ logo_path: 'branding/a.webp', updated_at: '2026-12-27' })).toContain('branding/a.webp')
})
