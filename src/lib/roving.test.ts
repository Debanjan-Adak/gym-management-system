import { describe, expect, it } from 'vitest'
import { stepIndex, tabStop } from './roving'

describe('stepIndex', () => {
  it('moves with the arrows and wraps', () => {
    expect(stepIndex('ArrowDown', 0, 3)).toBe(1)
    expect(stepIndex('ArrowRight', 2, 3)).toBe(0)
    expect(stepIndex('ArrowUp', 0, 3)).toBe(2)
    expect(stepIndex('ArrowLeft', 2, 3)).toBe(1)
  })
  it('jumps to the ends', () => {
    expect(stepIndex('Home', 2, 3)).toBe(0)
    expect(stepIndex('End', 0, 3)).toBe(2)
  })
  it('starts at an end when nothing is on', () => {
    expect(stepIndex('ArrowDown', -1, 3)).toBe(0)
    expect(stepIndex('ArrowUp', -1, 3)).toBe(2)
  })
  it('keeps to the keys asked for', () => {
    expect(stepIndex('ArrowRight', 0, 3, ['ArrowUp', 'ArrowDown'])).toBeNull()
    expect(stepIndex('Tab', 0, 3)).toBeNull()
    expect(stepIndex('ArrowDown', 0, 0)).toBeNull()
  })
})

describe('tabStop', () => {
  it('is the picked one, else the first', () => {
    expect(tabStop(['a', 'b'], 'b')).toBe('b')
    expect(tabStop(['a', 'b'], '')).toBe('a')
    expect(tabStop(['a', 'b'], 'gone')).toBe('a')
    expect(tabStop([], 'a')).toBeUndefined()
  })
})
