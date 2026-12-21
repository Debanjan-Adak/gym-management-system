import { describe, expect, it } from 'vitest'
import { attemptPlan, fitScale, ImageError } from '@/lib/image'

describe('image helpers', () => {
  it('steps quality down before size, then size down', () => {
    const plan = attemptPlan(1600, 0.82)
    expect(plan.slice(0, 3)).toEqual([{ side: 1600, quality: 0.82 }, { side: 1600, quality: 0.7 }, { side: 1600, quality: 0.55 }])
    expect(plan[3].side).toBe(1200)
    expect(plan.at(-1)!.side).toBeGreaterThanOrEqual(240)
  })
  it('never enlarges and keeps the long side at the limit', () => {
    expect(fitScale(800, 600, 1600)).toBe(1)
    expect(fitScale(4000, 3000, 1600)).toBe(0.4)
    expect(fitScale(3000, 4000, 1600)).toBe(0.4)
  })
  it('carries plain-words messages', () => {
    expect(new ImageError('not-image').message).toBe("That file isn't a photo. Pick a JPG or PNG.")
    expect(new ImageError('heic').message).toContain('Most Compatible')
  })
})
