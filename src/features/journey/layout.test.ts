import { describe, expect, it } from 'vitest'
import { area, GAP, MARGIN, PANEL, photoBoxes, SIZES, statBoxes, type Box, type Size } from './layout'

const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
/** The space to the nearest tile on the right of, or under, each tile. */
const gaps = (boxes: Box[]) => boxes.flatMap((a) => (['x', 'y'] as const).flatMap((k) => {
  const [len, o, olen] = k === 'x' ? (['w', 'y', 'h'] as const) : (['h', 'x', 'w'] as const)
  const next = boxes.filter((b) => b[k] >= a[k] + a[len] && b[o] < a[o] + a[olen] && a[o] < b[o] + b[olen]).map((b) => b[k] - a[k] - a[len])
  return next.length ? [Math.min(...next)] : []
}))

const inside = (b: Box, a: Box) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h

it('offers three ratios of the sizes the apps ask for', () => {
  expect(Object.entries(SIZES).map(([k, s]) => [k, s.w, s.h])).toEqual([['3:4', 1080, 1440], ['9:16', 1080, 1920], ['16:9', 1920, 1080]])
})

describe.each(['3:4', '9:16', '16:9'] as Size[])('%s', (size) => {
  const a = area(size)
  const { w, h, top, bottom } = SIZES[size]
  const canvas = { x: 0, y: 0, w, h }
  const wide = size === '16:9'
  it('keeps the room for tiles inside the safe area', () => {
    expect(a.y).toBeGreaterThan(top)
    expect(a.y + a.h).toBeLessThan(bottom)
    expect(a.x + a.w).toBe(w - MARGIN)
  })
  it.each([2, 3, 4, 5, 6])('%i stats fill the area with equal gaps and no hole', (n) => {
    const boxes = statBoxes(n, a)
    expect(boxes).toHaveLength(n)
    boxes.forEach((b, i) => {
      expect(inside(b, a)).toBe(true)
      boxes.slice(i + 1).forEach((c) => expect(overlap(b, c)).toBe(false))
    })
    for (const g of gaps(boxes)) expect(Math.abs(g - GAP)).toBeLessThanOrEqual(1)
    // Tiles and the gaps between them add up to the whole area.
    const covered = boxes.reduce((s, b) => s + (b.w + (b.x + b.w < a.x + a.w ? GAP : 0)) * (b.h + (b.y + b.h < a.y + a.h ? GAP : 0)), 0)
    expect(Math.abs(covered - a.w * a.h) / (a.w * a.h)).toBeLessThan(0.005)
    // The first spans the area: its width when tall, its height when wide. The others are all one size.
    expect(wide ? boxes[0].h : boxes[0].w).toBe(wide ? a.h : a.w)
    for (const b of boxes.slice(2)) {
      expect(Math.abs(b.w - boxes[1].w)).toBeLessThanOrEqual(1)
      expect(Math.abs(b.h - boxes[1].h)).toBeLessThanOrEqual(1)
    }
  })
  it('sets a lone stat as one card in the middle of the area', () => {
    const [b, ...rest] = statBoxes(1, a)
    expect(rest).toEqual([])
    expect(inside(b, a)).toBe(true)
    expect([b.x, b.w]).toEqual([a.x, a.w])
    expect(Math.abs(b.y - a.y - (a.y + a.h - b.y - b.h))).toBeLessThanOrEqual(1)
    expect(b.h).toBe(wide ? a.h : Math.round(a.w * 0.75))
  })
  it('gives one photo the whole picture, or its own side when wide', () => {
    const { frames, words } = photoBoxes(size, 1, 3)
    expect(frames).toEqual([wide ? { x: PANEL, y: 0, w: w - PANEL, h } : canvas])
    expect(inside(words, canvas)).toBe(true)
    if (wide) expect(words.x + words.w).toBeLessThanOrEqual(PANEL - MARGIN)
  })
  it.each([0, 3])('puts two photos side by side, clear of %i stats', (n) => {
    const { frames, words } = photoBoxes(size, 2, n)
    expect(frames).toHaveLength(2)
    expect(frames[1].x - frames[0].x - frames[0].w).toBe(GAP)
    expect(frames[1].y).toBe(frames[0].y)
    frames.forEach((f) => {
      expect(inside(f, canvas)).toBe(true)
      expect(f.h).toBeGreaterThan(f.w)
      if (n) expect(overlap(f, words)).toBe(false)
    })
  })
})
