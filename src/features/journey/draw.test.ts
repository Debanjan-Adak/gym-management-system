import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { START } from './crop'
import { drawJourney, grid, type Size } from './draw'
import type { Figure, FigureKey } from './figures'

// A stand-in canvas that records the words drawn. Its letters are wider than the real fonts' (Satoshi 900 runs near
// 0.58 of the size, the dot font near 0.65), so what fits here fits on a phone.
let drawn: string[] = []
function canvas() {
  let font = '10px x'
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (held, key: string) => {
      if (key === 'font') return font
      if (key === 'measureText') return (s: string) => ({ width: Array.from(s).length * Number(/([\d.]+)px/.exec(font)![1]) * (font.includes('dot') ? 0.68 : 0.62) })
      if (key === 'fillText') return (s: string) => { drawn.push(s) }
      return key in held ? held[key] : () => undefined
    },
    set: (held, key: string, value) => { if (key === 'font') font = value as string; else held[key] = value; return true },
  })
  return { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement
}

beforeEach(() => {
  drawn = []
  vi.stubGlobal('document', { documentElement: {}, createElement: canvas })
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: (n: string) => (n === '--font-dot' ? 'dot' : n === '--font-body' ? 'body' : '#000') }))
})
afterEach(() => vi.unstubAllGlobals())

const figure = (key: FigureKey, value: string, unit: string, label: string): Figure => ({ key, value, unit, label })
const figures: [Figure, string][] = [
  [figure('since', '12', 'weeks', 'since joining'), '12 weeks'],
  [figure('streak', '14', '', 'day streak'), '14 day streak'],
  [figure('visits', '1480', '', 'gym visits'), '1480 gym visits'],
  [figure('lift', '102.5', 'kg', 'Romanian deadlift, 12 reps'), '102.5 kg romanian deadlift'],
  [figure('lift', '1:05', 'min', 'Plank'), '1:05 min plank'],
  [figure('lift', '100', 'kg', 'Single arm dumbbell overhead triceps extension on an incline bench, 8 reps'), '100 kg best lift'],
]
const photo = { img: {} as CanvasImageSource, width: 900, height: 1200, view: START }
const cases = figures.flatMap(([f, words]) => (['story', 'post'] as Size[]).flatMap((size) => [{}, { now: photo }, { before: photo, now: photo }].map((photos) => ({ f, words, size, photos }))))

describe('the shared picture', () => {
  it('says one number, its name and markr., and nothing else', () => {
    for (const { f, words, size, photos } of cases) {
      drawn = []
      drawJourney(canvas(), { icon: null, figure: f, photos }, size)
      expect(drawn.filter((s) => s !== 'markr').join(' ').toLowerCase()).toBe(words)
      expect(drawn.filter((s) => s === 'markr')).toHaveLength(1)
    }
  })
  it('gives the photos the whole picture', () => {
    expect(drawJourney(canvas(), { icon: null, figure: null, photos: { now: photo } }, 'post')).toEqual([{ which: 'now', x: 0, y: 0, w: 1080, h: 1350 }])
    expect(drawJourney(canvas(), { icon: null, figure: null, photos: { before: photo, now: photo } }, 'post').map((f) => f.x)).toEqual([0, 540])
  })
  it('has something true to say with no figures yet', () => {
    drawJourney(canvas(), { icon: null, figure: null, photos: {} }, 'story')
    expect(drawn).toContain('Day one')
  })
})

describe('grid', () => {
  it('fits every mark', () => {
    for (const n of [1, 2, 15, 49, 366, 1500]) {
      const { cols, cell } = grid(n, 952, 800)
      expect(cell).toBeGreaterThan(0)
      expect(cols * cell).toBeLessThanOrEqual(952.01)
      expect(Math.ceil(n / cols) * cell).toBeLessThanOrEqual(800.01)
    }
  })
})
