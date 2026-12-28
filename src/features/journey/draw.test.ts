import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { START } from './crop'
import { drawJourney, type Design, type Journey, type Size } from './draw'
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
const LIFT = 'Romanian deadlift, 12 reps'
const figures = [
  figure('since', '12', 'weeks', 'since joining'), figure('streak', '14', '', 'day streak'), figure('visits', '48', '', 'gym visits'),
  figure('lift', '102.5', 'kg', LIFT), figure('weight', '−12.5', 'kg', 'weight change'),
]
// Every set of figures a member can leave on.
const sets = Array.from({ length: 2 ** figures.length - 1 }, (_, i) => figures.filter((_, k) => (i + 1) & (1 << k)))
const photo = { img: {} as CanvasImageSource, width: 900, height: 1200, view: START }
const photos = [{}, { now: photo }, { before: photo, now: photo }]
const names = [
  { name: 'Diya Shah', gym: 'Transform 360 Xtrem' },
  { name: 'Venkata Subrahmanya Lakshminarayanan Iyer-Chakraborty', gym: 'The Great Indian Strength and Conditioning Fitness Club' },
]

const words = (s: string) => s.split(/\s+/)

describe.each(['pair', 'number', 'under'] as Design[])('%s', (design) => {
  it.each(['story', 'post'] as Size[])('writes every word of every label whole (%s)', (size) => {
    const wrong: string[] = []
    for (const who of names) for (const set of sets) for (const [n, held] of photos.entries()) {
      const heroes = design === 'number' ? set.map((f) => f.key) : [null]
      for (const hero of heroes) {
        drawn = []
        const journey: Journey = { ...who, logo: null, figures: set, hero, record: hero === 'lift', photos: held }
        drawJourney(canvas(), journey, design, size)
        const all = drawn.flatMap(words)
        // The big-number design shows the hero alone; the others show every figure (four at most with no photo).
        const shown = design === 'number' ? set.filter((f) => f.key === hero) : design === 'pair' && !n ? set.slice(0, 4) : set.filter((f) => f.key !== 'since')
        const missing = shown.flatMap((f) => words(f.label)).filter((w) => !all.includes(w))
        if (missing.length || drawn.some((s) => s.includes('…'))) {
          wrong.push(`${who.name.slice(0, 5)} ${n} photos ${set.map((f) => f.key).join('+')} ${hero ?? ''}: ${missing.join(' ')} ${drawn.filter((s) => s.includes('…')).join(' | ')}`)
        }
      }
    }
    expect(wrong.slice(0, 8)).toEqual([])
  })
})

describe('photo words', () => {
  it.each(['pair', 'number', 'under'] as Design[])('says Before and Now only when there are both (%s)', (design) => {
    for (const [n, held] of photos.entries()) {
      drawn = []
      drawJourney(canvas(), { ...names[0], logo: null, figures, hero: 'streak', record: false, photos: held }, design, 'story')
      expect([drawn.includes('Before'), drawn.includes('Now')]).toEqual([n === 2, n === 2])
    }
  })
})
