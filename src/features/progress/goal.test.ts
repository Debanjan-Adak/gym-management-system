import { describe, expect, it } from 'vitest'
import { goalProgress, signed } from './goal'

describe('goalProgress', () => {
  it('fills towards a goal to lose', () => {
    expect(goalProgress(80, 75, 70)).toEqual({ fill: 0.5, reached: false, text: '5 kg to your 70 kg goal' })
  })
  it('fills towards a goal to gain', () => {
    expect(goalProgress(60, 63, 72)).toEqual({ fill: 0.25, reached: false, text: '9 kg to your 72 kg goal' })
  })
  it('stays empty when moving away', () => {
    expect(goalProgress(80, 83, 70).fill).toBe(0)
    expect(goalProgress(60, 58, 72).fill).toBe(0)
  })
  it('is full at the goal', () => {
    expect(goalProgress(80, 70, 70)).toEqual({ fill: 1, reached: true, text: 'At your 70 kg goal' })
  })
  it('stays full past the goal, either way', () => {
    expect(goalProgress(80, 68.5, 70)).toEqual({ fill: 1, reached: true, text: '1.5 kg past your 70 kg goal' })
    expect(goalProgress(60, 73, 72)).toEqual({ fill: 1, reached: true, text: '1 kg past your 72 kg goal' })
  })
  it('handles a first weight equal to the goal', () => {
    expect(goalProgress(70, 70, 70)).toEqual({ fill: 1, reached: true, text: 'At your 70 kg goal' })
    expect(goalProgress(70, 72, 70)).toEqual({ fill: 0, reached: false, text: '2 kg to your 70 kg goal' })
  })
})

describe('signed', () => {
  it('marks the direction', () => {
    expect([signed(1.54, 'kg'), signed(-2, 'cm'), signed(0.02, 'kg')]).toEqual(['+1.5 kg', '−2 cm', '0 kg'])
  })
})
