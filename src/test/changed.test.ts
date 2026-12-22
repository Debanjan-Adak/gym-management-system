import { expect, it } from 'vitest'
import { changed } from '@/lib/changed'

const start = { name: 'Monthly', price: 1500, note: 'One\r\nTwo', on: true, blank: NaN }

it('sees no change in an untouched form', () => {
  expect(changed(start, {})).toBe(false)
  expect(changed(start, { ...start, note: 'One\nTwo', price: '1500', blank: '' })).toBe(false)
})
it('sees no change once a field is put back', () => {
  expect(changed(start, { ...start, name: 'Monthly ' })).toBe(false)
})
it('sees a real change', () => {
  expect(changed(start, { ...start, name: 'Yearly' })).toBe(true)
  expect(changed(start, { ...start, on: false })).toBe(true)
  expect(changed(start, { ...start, blank: 5 })).toBe(true)
  expect(changed(start, { ...start, price: NaN })).toBe(true)
})
