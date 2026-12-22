import { describe, expect, it } from 'vitest'
import { MAX_TILT, tiltAt } from './tilt'

describe('tiltAt', () => {
  it('is flat at the centre', () => {
    expect(tiltAt(150, 100, 300, 200)).toEqual({ nx: 0, ny: 0, rx: 0, ry: 0 })
  })
  it('reaches the limit at the edges, turning towards the pointer', () => {
    expect(tiltAt(0, 0, 300, 200)).toEqual({ nx: -1, ny: -1, rx: MAX_TILT, ry: -MAX_TILT })
    expect(tiltAt(300, 200, 300, 200)).toEqual({ nx: 1, ny: 1, rx: -MAX_TILT, ry: MAX_TILT })
  })
  it('clamps a pointer outside the card', () => {
    expect(tiltAt(900, -500, 300, 200)).toEqual({ nx: 1, ny: -1, rx: MAX_TILT, ry: MAX_TILT })
  })
  it('stays within about 6 degrees in a corner', () => {
    expect(Math.hypot(MAX_TILT, MAX_TILT)).toBeLessThanOrEqual(6)
  })
  it('is flat for a card with no size yet', () => {
    expect(tiltAt(10, 10, 0, 0)).toEqual({ nx: 0, ny: 0, rx: 0, ry: 0 })
  })
})
