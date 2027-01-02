import { describe, expect, it } from 'vitest'
import { level, MAX_TILT, tiltAt, tipAt } from './tilt'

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

describe('level', () => {
  it('takes the first reading as flat', () => {
    expect(level(null, { beta: 40, gamma: -5 })).toEqual({ beta: 40, gamma: -5 })
  })
  it('follows a new grip slowly', () => {
    expect(level({ beta: 40, gamma: 0 }, { beta: 50, gamma: -10 })).toEqual({ beta: 40.08, gamma: -0.08 })
    let flat = { beta: 40, gamma: 0 }
    for (let i = 0; i < 600; i++) flat = level(flat, { beta: 50, gamma: 0 })
    expect(flat.beta).toBeCloseTo(50, 0)
  })
  it('starts afresh when a reading jumps', () => {
    expect(level({ beta: 80, gamma: 85 }, { beta: 100, gamma: -85 })).toEqual({ beta: 100, gamma: -85 })
    expect(level({ beta: 170, gamma: 0 }, { beta: -170, gamma: 0 })).toEqual({ beta: -170, gamma: 0 })
  })
})

describe('tipAt', () => {
  const flat = { beta: 40, gamma: 0 }
  it('is flat as usually held', () => {
    expect(tipAt(flat, flat)).toEqual({ nx: 0, ny: 0 })
  })
  it('follows side to side with gamma and front to back with beta', () => {
    expect(tipAt(flat, { beta: 30, gamma: 10 })).toEqual({ nx: 0.5, ny: -0.5 })
  })
  it('stops at the edges', () => {
    expect(tipAt(flat, { beta: 120, gamma: -70 })).toEqual({ nx: -1, ny: 1 })
  })
})
