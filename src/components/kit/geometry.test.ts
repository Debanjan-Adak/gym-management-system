import { describe, expect, it } from 'vitest'
import { dotCounts, figureEms, pillBars, ringArc, segmentDots, shownLabels, splitBar } from './geometry'

describe('figureEms', () => {
  it('is wider for longer values and for a unit', () => {
    expect(figureEms('12')).toBe(1.33)
    expect(figureEms('₹1,25,000')).toBeGreaterThan(figureEms('125000'))
    expect(figureEms('12', 'days left')).toBeGreaterThan(figureEms('12'))
  })
})

describe('pillBars', () => {
  it('scales to the tallest from a zero line at the bottom', () => {
    expect(pillBars([5, 10]).bars).toEqual([{ kind: 'up', bottom: 0, height: 50 }, { kind: 'up', bottom: 0, height: 100 }])
  })
  it('hangs negatives below a raised zero line', () => {
    const { base, bars } = pillBars([30, -10])
    expect(base).toBe(25)
    expect(bars[0]).toEqual({ kind: 'up', bottom: 25, height: 75 })
    expect(bars[1]).toEqual({ kind: 'down', bottom: 0, height: 25 })
  })
  it('keeps zero and missing apart', () => {
    expect(pillBars([0, null, undefined, NaN]).bars.map((b) => b.kind)).toEqual(['zero', 'none', 'none', 'none'])
  })
  it('handles all negative and no data', () => {
    expect(pillBars([-4]).base).toBe(100)
    expect(pillBars([]).bars).toEqual([])
  })
})

describe('shownLabels', () => {
  it('writes every label up to seven', () => {
    expect(shownLabels(7, 3)).toEqual(Array(7).fill(true))
  })
  it('thins past seven and clears the highlight\'s neighbours', () => {
    expect(shownLabels(12).filter(Boolean)).toHaveLength(6)
    const s = shownLabels(12, 3)
    expect([s[2], s[3], s[4]]).toEqual([false, true, false])
  })
})

describe('dotCounts', () => {
  it('uses one dot per unit when they fit', () => {
    expect(dotCounts([0, 2, 6])).toEqual({ per: 1, counts: [0, 2, 6] })
  })
  it('groups large counts and never hides a small one', () => {
    expect(dotCounts([1, 60, null])).toEqual({ per: 10, counts: [1, 6, 0] })
  })
})

describe('splitBar', () => {
  it('fills toward a goal and places a marker', () => {
    expect(splitBar([25], 100, 50)).toEqual({ widths: [25], marker: 50 })
  })
  it('uses the sum with no total, or when past the total', () => {
    expect(splitBar([1, 3]).widths).toEqual([25, 75])
    expect(splitBar([150, 50], 100).widths).toEqual([75, 25])
  })
  it('draws nothing for missing, negative or empty', () => {
    expect(splitBar([null, -5])).toEqual({ widths: [0, 0], marker: null })
  })
})

describe('segmentDots', () => {
  const count = (dots: number[], i: number) => dots.filter((d) => d === i).length
  it('fills in order and always draws every dot', () => {
    expect(segmentDots([50], 4)).toEqual([0, 0, -1, -1])
    expect(segmentDots([33.3, 33.3, 33.4], 20)).toHaveLength(20)
    expect(segmentDots([], 3)).toEqual([-1, -1, -1])
  })
  it('never looks finished or empty when it is not', () => {
    expect(count(segmentDots([99.9], 20), -1)).toBe(1)
    expect(count(segmentDots([0.1], 20), 0)).toBe(1)
    expect(count(segmentDots([100], 20), -1)).toBe(0)
    expect(count(segmentDots([0], 20), 0)).toBe(0)
  })
})

describe('ringArc', () => {
  it('caps the arc but not the percent', () => {
    expect(ringArc(130)).toMatchObject({ fraction: 1, percent: 130 })
    expect(ringArc(130).extra).toBeCloseTo(0.3)
    expect(ringArc(250).extra).toBe(1)
  })
  it('says nothing for a missing value or no goal', () => {
    expect(ringArc(null).percent).toBeNull()
    expect(ringArc(5, 0).percent).toBeNull()
    expect(ringArc(-5)).toMatchObject({ fraction: 0, percent: -5 })
  })
})
