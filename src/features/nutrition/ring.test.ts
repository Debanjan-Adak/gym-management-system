import { describe, expect, it } from 'vitest'
import { ringArcs } from './ring'

describe('ringArcs', () => {
  it('draws nothing when there is nothing', () => expect(ringArcs([0, 0, 0])).toEqual([]))
  it('fills the ring with a part that is alone', () => expect(ringArcs([0, 320, 0])).toEqual([{ i: 1, start: 0, length: 100 }]))
  it('splits the ring by share, one after the other', () => {
    expect(ringArcs([100, 200, 100])).toEqual([{ i: 0, start: 0, length: 25 }, { i: 1, start: 25, length: 50 }, { i: 2, start: 75, length: 25 }])
  })
  it('keeps a very small part visible and the whole still 100', () => {
    const arcs = ringArcs([1, 600, 399])
    expect(arcs[0].length).toBe(6)
    expect(arcs[1].length / arcs[2].length).toBeCloseTo(600 / 399)
    expect(arcs.reduce((t, a) => t + a.length, 0)).toBeCloseTo(100)
  })
})
