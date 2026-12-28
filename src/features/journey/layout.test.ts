import { describe, expect, it } from 'vitest'
import { area, GAP, photoBoxes, SIZES, statBoxes, WIDTH, type Box, type Size } from './layout'

const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
/** The space to the nearest tile on the right of, or under, each tile. */
const gaps = (boxes: Box[]) => boxes.flatMap((a) => (['x', 'y'] as const).flatMap((k) => {
  const [len, o, olen] = k === 'x' ? (['w', 'y', 'h'] as const) : (['h', 'x', 'w'] as const)
  const next = boxes.filter((b) => b[k] >= a[k] + a[len] && b[o] < a[o] + a[olen] && a[o] < b[o] + b[olen]).map((b) => b[k] - a[k] - a[len])
  return next.length ? [Math.min(...next)] : []
}))

describe.each(['story', 'post'] as Size[])('%s', (size) => {
  const a = area(size)
  it('keeps the room for tiles inside the safe area', () => {
    const { top, bottom } = SIZES[size]
    expect(a.y).toBeGreaterThan(top)
    expect(a.y + a.h).toBeLessThan(bottom)
    expect(a.x + a.w).toBeLessThanOrEqual(WIDTH)
  })
  it.each([1, 2, 3, 4, 5, 6])('%i stats fill the area with equal gaps and no hole', (n) => {
    const boxes = statBoxes(n, a)
    expect(boxes).toHaveLength(n)
    boxes.forEach((b, i) => {
      expect(b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h).toBe(true)
      boxes.slice(i + 1).forEach((c) => expect(overlap(b, c)).toBe(false))
    })
    for (const g of gaps(boxes)) expect(Math.abs(g - GAP)).toBeLessThanOrEqual(1)
    // Tiles and the gaps between them add up to the whole area.
    const covered = boxes.reduce((s, b) => s + (b.w + (b.x + b.w < a.x + a.w ? GAP : 0)) * (b.h + (b.y + b.h < a.y + a.h ? GAP : 0)), 0)
    expect(Math.abs(covered - a.w * a.h) / (a.w * a.h)).toBeLessThan(0.005)
    // The first is full width; the others are all one size.
    expect(boxes[0].w).toBe(a.w)
    for (const b of boxes.slice(2)) {
      expect(Math.abs(b.w - boxes[1].w)).toBeLessThanOrEqual(1)
      expect(Math.abs(b.h - boxes[1].h)).toBeLessThanOrEqual(1)
    }
  })
  it('puts photos over one row of stats', () => {
    for (const n of [0, 1, 2, 3]) {
      const { tiles, frames } = photoBoxes('compare', size, n)
      expect(tiles).toHaveLength(n)
      expect(frames).toHaveLength(2)
      expect(frames[1].x - frames[0].x - frames[0].w).toBe(GAP)
      if (n) expect(tiles[0].y - frames[0].y - frames[0].h).toBe(GAP)
      expect((tiles[0] ?? frames[0]).y + (tiles[0] ?? frames[0]).h).toBe(a.y + a.h)
    }
  })
})
