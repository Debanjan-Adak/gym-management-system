import { describe, expect, it } from 'vitest'
import { percents, piePaths, threeShares } from '@/components/kit/geometry'

const share = (label: string, value: number) => ({ label, value })

describe('shares', () => {
  it('gives whole percents that add up to 100', () => {
    expect(percents([1, 1, 1])).toEqual([34, 33, 33])
    expect(percents([0, 0])).toEqual([0, 0])
  })
  it('draws each slice clockwise from the top, one share as a full circle', () => {
    expect(piePaths([3, 1])).toEqual(['M50 50L50 0A50 50 0 1 1 0 50Z', 'M50 50L0 50A50 50 0 0 1 50 0Z'])
    expect(piePaths([7])).toEqual(['M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z'])
  })
  it('keeps three, biggest first', () => {
    expect(threeShares([share('UPI', 1), share('Cash', 5)])).toEqual([share('Cash', 5), share('UPI', 1)])
  })
  it('adds the rest up as one "Other" past three', () => {
    expect(threeShares([share('Card', 2), share('Cash', 5), share('Online', 1), share('UPI', 4)]))
      .toEqual([share('Cash', 5), share('UPI', 4), share('Other', 3)])
    expect(threeShares([share('Other', 9), share('Cash', 5), share('UPI', 4), share('Card', 2)]))
      .toEqual([share('Other', 11), share('Cash', 5), share('UPI', 4)])
  })
})
