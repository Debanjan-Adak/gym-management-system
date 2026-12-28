import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { START } from './crop'
import { drawJourney, type Journey } from './draw'
import type { Figure, FigureKind } from './figures'
import { SIZES, type Design, type Size } from './layout'

// A stand-in canvas that records the words drawn and where. Its letters are wider than the real fonts'
// (Satoshi runs near 0.58 of the size, the dot font near 0.65), so what fits here fits on a phone.
let drawn: { s: string; x: number; y: number; left: number; right: number; px: number }[] = []
function canvas() {
  let font = '10px x'
  let align = 'left'
  const widthOf = (s: string) => Array.from(s).length * Number(/([\d.]+)px/.exec(font)![1]) * (font.includes('dot') ? 0.68 : 0.6)
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (held, key: string) => {
      if (key === 'font') return font
      if (key === 'measureText') return (s: string) => ({ width: widthOf(s) })
      if (key === 'fillText') return (s: string, x: number, y: number) => {
        const w = widthOf(s)
        const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
        drawn.push({ s, x, y, left, right: left + w, px: Number(/([\d.]+)px/.exec(font)![1]) })
      }
      return key in held ? held[key] : () => undefined
    },
    set: (held, key: string, value) => {
      if (key === 'font') font = value as string
      else if (key === 'textAlign') align = value as string
      else held[key] = value
      return true
    },
  })
  return { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement
}

beforeEach(() => {
  drawn = []
  vi.stubGlobal('document', { documentElement: {}, createElement: canvas })
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (n: string) => (n === '--font-dot' ? 'dot' : n === '--font-body' ? 'body' : '#000') }))
})
afterEach(() => vi.unstubAllGlobals())

const f = (kind: FigureKind, value: string, unit: string, label: string): Figure => ({ id: label, kind, value, unit, label })
const stats = [
  f('lift', '102.5', 'kg', 'Romanian deadlift'), f('visits', '1480', '', 'visits'), f('hours', '2210', '', 'hours trained'),
  f('since', '104', 'weeks', 'since joining'), f('lift', '1:05', 'min', 'Plank'),
  f('lift', '100', 'kg', 'Single arm dumbbell overhead triceps extension on an incline bench'),
]
const photo = { img: {} as CanvasImageSource, width: 900, height: 1200, view: START }
const week = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map((day) => ({ day, state: 'done' as const }))
const journey = (design: Design, n: number, photos: Journey['photos'] = {}): Journey =>
  ({ design, icon: null, name: 'Diya', figures: stats.slice(0, n), photos, streak: f('streak', '12', '', 'day streak'), week })

describe('the shared picture', () => {
  const cases = (['story', 'post'] as Size[]).flatMap((size) => [
    ...[1, 2, 3, 4, 5, 6].map((n) => [size, journey('stats', n)] as const),
    ...[0, 1, 2, 3].flatMap((n) => [[size, journey('photo', n, { now: photo })] as const, [size, journey('compare', n, { before: photo, now: photo })] as const]),
    [size, journey('streak', 0)] as const,
  ])
  it('keeps every word inside the safe area, at a readable size', () => {
    for (const [size, d] of cases) {
      drawn = []
      drawJourney(canvas(), d, size)
      for (const t of drawn) {
        expect(t.y, `${size} ${d.design} ${d.figures.length} ${t.s}`).toBeGreaterThan(SIZES[size].top)
        expect(t.y).toBeLessThanOrEqual(SIZES[size].bottom)
        expect(t.left, `${size} ${d.design} ${d.figures.length} ${t.s}`).toBeGreaterThanOrEqual(64)
        expect(t.right).toBeLessThanOrEqual(1016.5)
        expect(t.px, `${size} ${d.design} ${d.figures.length} ${t.s}`).toBeGreaterThanOrEqual(30)
      }
      expect(drawn.filter((t) => t.s === 'markr')).toHaveLength(1)
      expect(drawn.filter((t) => t.s === 'Diya')).toHaveLength(1)
    }
  })
  it('shows every picked stat once, a lift too long as "Best lift"', () => {
    drawJourney(canvas(), journey('stats', 6), 'story')
    const words = drawn.map((t) => t.s).join(' ')
    for (const value of ['102.5', '1480', '2210', '104', '1:05', '100']) expect(drawn.filter((t) => t.s === value)).toHaveLength(1)
    expect(words).toContain('Romanian')
    expect(words).toContain('Best')
  })
  it('returns the frames, empty until a photo is added', () => {
    expect(drawJourney(canvas(), journey('compare', 0, { now: photo }), 'post').map((x) => [x.which, x.empty])).toEqual([['before', true], ['now', false]])
    expect(drawJourney(canvas(), journey('photo', 3, { now: photo }), 'story')).toEqual([{ which: 'now', empty: false, x: 0, y: 0, w: 1080, h: 1920 }])
    expect(drawJourney(canvas(), journey('stats', 3), 'post')).toEqual([])
  })
  it('has something true to say with no figures yet', () => {
    drawJourney(canvas(), journey('stats', 0), 'story')
    expect(drawn.map((t) => t.s)).toContain('Day one')
  })
  it('draws a small copy at the size asked for', () => {
    const c = canvas()
    drawJourney(c, journey('stats', 3), 'story', 0.25)
    expect([c.width, c.height]).toEqual([270, 480])
  })
})
