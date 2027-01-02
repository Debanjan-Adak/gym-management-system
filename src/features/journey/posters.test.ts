import { describe, expect, it, vi } from 'vitest'
import type { Figure } from './figures'
import { posterBoxes, SIZES, type Box, type Size } from './layout'
import { artFrom, barbell, BAR, chainDots, fieldDots, liftArt, monthDots, PLATES, plates, type Dot } from './posters'

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }))

const SHAPES = Object.keys(SIZES) as Size[]
const inside = (d: Dot, b: Box) => d.x - d.r >= b.x - 0.01 && d.x + d.r <= b.x + b.w + 0.01 && d.y - d.r >= b.y - 0.01 && d.y + d.r <= b.y + b.h + 0.01
const apart = (dots: Dot[]) => dots.every((a, i) => dots.slice(i + 1).every((b) => Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r))
const visit = (day: string, minutes: number | null, status = 'COMPLETED') =>
  ({ check_in: `${day}T06:00:00+05:30`, check_out: minutes === null ? null : new Date(Date.parse(`${day}T06:00:00+05:30`) + minutes * 60_000).toISOString(), status })
const weekend = (d: string) => [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())
const art = (visits: ReturnType<typeof visit>[], streak = 0, today = '2026-12-31') => artFrom({ visits, today, streak, closed: weekend })

describe('the visits poster', () => {
  it.each(SHAPES)('draws one dot for every visit, apart and inside the picture (%s)', (size) => {
    const box = posterBoxes(size).art
    for (const n of [3, 47, 1480]) {
      const dots = fieldDots(n, box)
      expect(dots).toHaveLength(n)
      expect(dots.every((d) => inside(d, box))).toBe(true)
      expect(apart(dots)).toBe(true)
    }
  })
})

describe('the streak poster', () => {
  it('takes the last days of the run, never a weekend', () => {
    const days = ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-28', '2026-12-29'].map((d) => visit(d, 60))
    expect(art(days, 3).run).toEqual(['2026-12-25', '2026-12-28', '2026-12-29'])
    expect(art(days, 0).run).toEqual([])
  })
  it.each(SHAPES)('draws a dot for each day, each one step from the day before (%s)', (size) => {
    const box = posterBoxes(size).art
    for (const n of [3, 18, 380]) {
      const { dots, pitch } = chainDots(n, box)
      expect(dots).toHaveLength(n)
      expect(dots.every((d) => inside(d, box))).toBe(true)
      expect(apart(dots)).toBe(true)
      // Along the row, or straight down at its end: the line never jumps.
      dots.slice(1).forEach((d, i) => expect(Math.hypot(d.x - dots[i].x, d.y - dots[i].y)).toBeCloseTo(pitch, 5))
    }
  })
})

describe('the month poster', () => {
  const m = art([visit('2026-12-01', 120), visit('2026-12-02', 30), visit('2026-12-03', null), visit('2026-12-04', 60, 'MANUALLY_CLOSED')]).month!
  it('keeps only real time: a visit staff closed has none', () => {
    expect([m.month, m.lead, m.days.length]).toEqual(['2026-12', 1, 31])
    expect(m.days.slice(0, 5)).toEqual([120, 30, null, null, undefined])
  })
  it('sizes a day by its time, by area', () => {
    const [long, short, open, closed, rest] = monthDots(m, posterBoxes('3:4').art)
    expect((short.r / long.r) ** 2).toBeCloseTo(30 / 120, 5)
    expect([open.state, closed.state, rest.state]).toEqual(['untimed', 'untimed', 'rest'])
    expect(rest.r).toBeLessThan(short.r)
  })
  it('falls back to the month before early in a month, and is not offered under three days', () => {
    const days = [visit('2026-12-01', 60), visit('2026-12-02', 60), visit('2026-12-03', 60)]
    expect(art(days, 0, '2027-01-01').month?.month).toBe('2026-12')
    expect(art(days.slice(1), 0, '2027-01-01').month).toBeNull()
  })
})

describe('the lift poster', () => {
  it('puts on each side exactly the plates that make the weight', () => {
    expect(plates(20)).toEqual([])
    expect(plates(102.5)).toEqual([25, 15, 1.25])
    expect(plates(100)).toEqual([25, 15])
    expect(plates(300)).toEqual([25, 25, 25, 25, 25, 15])
    for (let kg = BAR; kg <= 500; kg += 2.5) {
      const side = plates(kg)!
      expect(BAR + 2 * side.reduce((a, b) => a + b, 0)).toBe(kg)
      expect(side.every((p) => PLATES.includes(p))).toBe(true)
    }
    for (const kg of [15, 101, 22]) expect(plates(kg), `${kg}`).toBeNull()
  })
  it('draws plates only for a lift on the bar', () => {
    const f = (label: string, value = '60', unit = 'kg'): Figure => ({ id: label, kind: 'lift', label, value, unit })
    expect(liftArt(f('Bench press'))).toEqual({ kind: 'barbell', side: [20] })
    expect(liftArt(f('Dumbbell fly'))?.kind).toBe('dumbbell')
    for (const other of ['Leg press', 'Lat pulldown', 'Smith machine squat', 'Skull crusher']) expect(liftArt(f(other)), other).toBeNull()
    expect(liftArt(f('Squat', '61'))).toBeNull()
    expect(liftArt(f('Plank', '1:05', 'min'))).toEqual({ kind: 'time', seconds: 65 })
    expect(liftArt(f('Push-up', '12', 'reps'))).toEqual({ kind: 'reps', n: 12 })
    expect(liftArt(f('Treadmill run', '5', 'km'))).toBeNull()
  })
  it.each(SHAPES)('fits the loaded bar in the picture (%s)', (size) => {
    const box = posterBoxes(size).art
    for (const kg of [20, 60, 500]) {
      const { bar, discs } = barbell(plates(kg)!, box)
      expect(discs).toHaveLength(plates(kg)!.length * 2)
      for (const p of [...bar, ...discs]) {
        expect(p.x).toBeGreaterThanOrEqual(box.x - 0.01)
        expect(p.x + p.w).toBeLessThanOrEqual(box.x + box.w + 0.01)
        expect(p.y).toBeGreaterThanOrEqual(box.y)
        expect(p.y + p.h).toBeLessThanOrEqual(box.y + box.h + 0.01)
      }
    }
  })
})
