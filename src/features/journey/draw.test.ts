import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { START } from './crop'
import { drawJourney, type Journey } from './draw'
import type { Figure, FigureKind } from './figures'
import { PANEL, SIZES, TYPE, type Design, type Size } from './layout'

// A stand-in canvas that records the words drawn and where. Its letters are wider than the real fonts'
// (Satoshi runs near 0.58 of the size, the dot font near 0.65), so what fits here fits on a phone.
let drawn: { s: string; x: number; y: number; left: number; right: number; px: number; font: string }[] = []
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
        drawn.push({ s, x, y, left, right: left + w, px: Number(/([\d.]+)px/.exec(font)![1]), font })
      }
      if (key === 'createLinearGradient') return () => ({ addColorStop: () => undefined })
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
const run = ['2026-12-23', '2026-12-24', '2026-12-28', '2026-12-29', '2026-12-30']
const art = { visits: 148, run, yoga: false, month: { month: '2026-12', lead: 1, days: Array.from({ length: 31 }, (_, i) => (i % 2 ? 60 + i : undefined)) } }
const journey = (design: Design, n: number, photos: Journey['photos'] = {}): Journey =>
  ({ design, icon: null, gym: 'Iron Den', name: 'Diya', figures: stats.slice(0, n), photos, streak: f('streak', '12', '', 'day streak'), art, lift: stats[0] })

const SHAPES = ['3:4', '9:16', '16:9'] as Size[]
const said = (d: Journey, size: Size) => {
  drawn = []
  drawJourney(canvas(), d, size)
  return drawn
}

describe('the shared picture', () => {
  const sets: Journey['photos'][] = [{}, { now: photo }, { before: photo }, { before: photo, now: photo }]
  const cases = SHAPES.flatMap((size) => [
    ...[0, 1, 2, 3, 4, 5, 6].map((n) => [size, journey('stats', n)] as const),
    ...[0, 1, 2, 3].flatMap((n) => sets.flatMap((ph) => [[size, journey('photo', n, ph)] as const, [size, journey('compare', n, ph)] as const])),
    ...(['visits', 'lift', 'streak', 'month'] as const).map((d) => [size, journey(d, 0)] as const),
  ])
  it('keeps every word inside the safe area, at a readable size, with the gym and markr. on it', () => {
    for (const [size, d] of cases) {
      const at = `${size} ${d.design} ${d.figures.length} ${Object.keys(d.photos).join('+')}`
      for (const t of said(d, size)) {
        expect(t.y, `${at} ${t.s}`).toBeGreaterThan(SIZES[size].top)
        expect(t.y, `${at} ${t.s}`).toBeLessThanOrEqual(SIZES[size].bottom)
        expect(t.left, `${at} ${t.s}`).toBeGreaterThanOrEqual(64)
        expect(t.right, `${at} ${t.s}`).toBeLessThanOrEqual(SIZES[size].w - 63.5)
        expect(t.px, `${at} ${t.s}`).toBeGreaterThanOrEqual(30)
      }
      // A poster says the gym and the first name together, small.
      const poster = ['visits', 'lift', 'streak', 'month'].includes(d.design)
      for (const word of poster ? ['markr', 'Iron Den, Diya'] : ['markr', 'Iron Den', 'Diya']) expect(drawn.filter((t) => t.s === word), `${at} ${word}`).toHaveLength(1)
    }
  })
  it('uses only the sizes in the scale, one for every stat name and one for the other numbers', () => {
    const scale: number[] = [...TYPE.gym, TYPE.name, TYPE.unit, ...TYPE.label, ...TYPE.number, ...TYPE.poster]
    const values = stats.map((s) => s.value)
    for (const [size, d] of cases) {
      const at = `${size} ${d.design} ${d.figures.length} ${Object.keys(d.photos).join('+')}`
      const t = said(d, size)
      for (const x of t) expect(scale, `${at} ${x.s}`).toContain(x.px)
      // Stat names are the 700 words that are not a unit or a pill.
      const names = t.filter((x) => x.font.startsWith('700') && !['kg', 'weeks', 'min', 'Before', 'Now'].includes(x.s))
      expect(new Set(names.map((x) => x.px)).size, at).toBeLessThanOrEqual(1)
      const others = values.slice(1, d.figures.length).map((v) => t.find((x) => x.s === v && x.font.includes('dot'))?.px).filter(Boolean)
      expect(new Set(others).size, at).toBeLessThanOrEqual(1)
    }
  })
  it('writes stat names in sentence case', () => {
    const words = said(journey('stats', 4), '3:4').map((t) => t.s).join(' ')
    for (const name of ['Visits', 'Hours', 'Since']) expect(words).toContain(name)
  })
  it('keeps the words off the photos when wide', () => {
    for (const d of [journey('photo', 3, { now: photo }), journey('compare', 3, { before: photo, now: photo })]) {
      for (const t of said(d, '16:9').filter((t) => t.s !== 'Before' && t.s !== 'Now')) expect(t.right, t.s).toBeLessThanOrEqual(PANEL - 64)
    }
  })
  it('shortens a long gym name with an ellipsis only as a last resort', () => {
    const gym = 'The Extraordinarily Long Strength Conditioning and Wellness Academy of South Kolkata'
    for (const size of SHAPES) {
      const t = said({ ...journey('photo', 3, { now: photo }), gym }, size)
      const rows = t.filter((x) => gym.startsWith(x.s.replace('…', '').split(' ')[0]))
      expect(rows.length, size).toBeGreaterThan(0)
      expect(t.some((x) => x.s.endsWith('…')), size).toBe(true)
      for (const x of t) expect(x.right, `${size} ${x.s}`).toBeLessThanOrEqual(SIZES[size].w - 63.5)
    }
    expect(said({ ...journey('stats', 3), gym: 'Iron Den Fitness Studio' }, '3:4').some((x) => x.s.endsWith('…'))).toBe(false)
  })
  it('shows every picked stat once, a lift too long as "Best lift"', () => {
    for (const size of SHAPES) {
      const words = said(journey('stats', 6), size).map((t) => t.s).join(' ')
      for (const value of ['102.5', '1480', '2210', '104', '1:05', '100']) expect(drawn.filter((t) => t.s === value)).toHaveLength(1)
      expect(words).toContain('Romanian')
      expect(words).toContain('Best')
    }
  })
  it('asks for no photo on the picture itself', () => {
    for (const size of SHAPES) for (const design of ['photo', 'compare'] as Design[]) {
      expect(drawJourney(canvas(), journey(design, 3), size)).toEqual([])
      const words = said(journey(design, 3), size).map((t) => t.s)
      expect(words).toContain('102.5')
      expect(words.join(' ')).not.toContain('Add')
    }
  })
  it('returns a frame for each photo on the picture', () => {
    expect(drawJourney(canvas(), journey('compare', 0, { before: photo, now: photo }), '3:4').map((x) => x.which)).toEqual(['before', 'now'])
    expect(drawJourney(canvas(), journey('compare', 3, { before: photo }), '9:16')).toEqual([{ which: 'before', x: 0, y: 0, w: 1080, h: 1920 }])
    expect(drawJourney(canvas(), journey('photo', 3, { now: photo }), '16:9')).toEqual([{ which: 'now', x: PANEL, y: 0, w: 1920 - PANEL, h: 1080 }])
    expect(drawJourney(canvas(), journey('stats', 3, { now: photo }), '3:4')).toEqual([])
  })
  it('names a lone before photo', () => {
    expect(said(journey('compare', 3, { before: photo }), '3:4').map((t) => t.s)).toContain('Before')
  })
  it('has something true to say with no figures yet', () => {
    expect(said(journey('stats', 0), '3:4').map((t) => t.s)).toContain('Day one')
    expect(said(journey('photo', 0), '16:9').map((t) => t.s)).toContain('Day one')
  })
  it('leaves small words off a preview, and keeps the real picture once the photos are in', () => {
    const preview = (d: Journey) => {
      drawn = []
      drawJourney(canvas(), d, '3:4', 0.2, true)
      return drawn.map((t) => t.s)
    }
    for (const design of ['stats', 'photo', 'compare'] as Design[]) {
      expect(preview(journey(design, 3))).toEqual(['102.5', 'kg', '1480', '2210'])
    }
    expect(preview(journey('compare', 3, { before: photo, now: photo }))).toContain('Before')
    expect(preview(journey('photo', 3, { now: photo }))).toContain('Iron Den')
  })
  it('draws a small copy at the size asked for', () => {
    const c = canvas()
    drawJourney(c, journey('stats', 3), '9:16', 0.25)
    expect([c.width, c.height]).toEqual([270, 480])
  })
})
