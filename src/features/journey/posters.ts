// The one-idea posters: what each one needs, and where its circles go. No drawing here, so it can be tested.
import { visitDate } from '@/features/member/attendance-stats'
import type { Figure } from './figures'
import type { Box } from './layout'

type Visit = { check_in: string; check_out: string | null; status: string }
/** One month, a place per day: minutes trained, null for a visit with no real leaving time, undefined for no visit. */
export type Month = { month: string; lead: number; days: (number | null | undefined)[] }
export type Art = {
  /** Every visit. */
  visits: number
  /** The days of the running streak, oldest first. */
  run: string[]
  /** Saturday and Sunday instead of Monday to Friday. */
  yoga: boolean
  /** The running month, or early in a month the one before; null under three days. */
  month: Month | null
}
export type Dot = { x: number; y: number; r: number }

/** Under this many, a poster is not offered. */
export const FEW = 3

const dayOf = (d: string) => new Date(`${d}T00:00:00Z`)
/** Monday is 0. */
const weekdayOf = (d: string) => (dayOf(d).getUTCDay() + 6) % 7

function monthOf(visits: Visit[], month: string): Month | null {
  const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
  const days: Month['days'] = Array.from({ length }, () => undefined)
  for (const v of visits) {
    const d = visitDate(v.check_in)
    if (!d.startsWith(month)) continue
    const i = Number(d.slice(8)) - 1
    // A visit staff had to close has no real leaving time.
    const min = v.check_out && v.status !== 'MANUALLY_CLOSED' ? Math.max(0, Math.round((Date.parse(v.check_out) - Date.parse(v.check_in)) / 60_000)) : 0
    days[i] = min ? (days[i] ?? 0) + min : (days[i] ?? null)
  }
  return days.filter((d) => d !== undefined).length < FEW ? null : { month, lead: weekdayOf(`${month}-01`), days }
}

export function artFrom({ visits, today, streak, yoga, closed }: {
  visits: Visit[]; today: string; streak: number; yoga: boolean; closed: (d: string) => boolean
}): Art {
  const counted = [...new Set(visits.map((v) => visitDate(v.check_in)))].filter((d) => d <= today && !closed(d)).sort()
  const month = today.slice(0, 7)
  const before = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 2, 1)).toISOString().slice(0, 7)
  return { visits: visits.length, run: streak > 0 ? counted.slice(-streak) : [], yoga, month: monthOf(visits, month) ?? monthOf(visits, before) }
}

export const monthName = (month: string) => dayOf(`${month}-01`).toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' })

// ---- Which drawing a lift gets ----

/** Lifts done on the 20 kg bar, by the shared list's names. A name not here gets no plates. */
const BARBELL = ['bench press', 'incline bench press', 'squat', 'front squat', 'romanian deadlift', 'deadlift', 'overhead press', 'hip thrust']
const DUMBBELL = ['hammer curl', 'lateral raise']
/** Standard plates, heaviest first. */
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25]
export const BAR = 20

/** The plates on one side of a 20 kg bar that make up `kg` exactly, or null when no standard ones do. */
export function plates(kg: number): number[] | null {
  // In quarter kilos, so halves and quarters never drift.
  let left = ((kg - BAR) / 2) * 4
  if (!(left >= 0) || !Number.isInteger(left)) return null
  const out: number[] = []
  for (const p of PLATES) for (; left >= p * 4; left -= p * 4) out.push(p)
  return left ? null : out
}

export type LiftArt = { kind: 'barbell'; side: number[] } | { kind: 'dumbbell' } | { kind: 'stack' } | { kind: 'reps'; n: number } | { kind: 'time'; seconds: number }

export function liftArt(f: Figure): LiftArt | null {
  const name = f.label.trim().toLowerCase()
  if (f.unit === 'reps') return { kind: 'reps', n: Number(f.value) }
  if (f.unit === 's') return { kind: 'time', seconds: Number(f.value) }
  if (f.unit === 'min') {
    const [m, s] = f.value.split(':').map(Number)
    return { kind: 'time', seconds: m * 60 + s }
  }
  if (f.unit !== 'kg') return null
  if (/dumbbell/.test(name) || DUMBBELL.includes(name)) return { kind: 'dumbbell' }
  const barbell = !/smith|machine|cable/.test(name) && (BARBELL.includes(name) || name.startsWith('barbell '))
  const side = barbell ? plates(Number(f.value)) : null
  return side ? { kind: 'barbell', side } : { kind: 'stack' }
}

// ---- Where the circles go ----

/** A dot never grows past this, so a few stay dots in a calm field. */
const MOST = 240

/** `n` round dots filling the box as large as they can, read like lines of words; the newest is the last. */
export function fieldDots(n: number, b: Box): Dot[] {
  let cols = 1
  let pitch = 0
  for (let c = 1; c <= n; c++) {
    const each = Math.min(b.w / c, b.h / Math.ceil(n / c), MOST)
    // On a tie the wider row wins.
    if (each >= pitch) [cols, pitch] = [c, each]
  }
  const x = b.x + (b.w - cols * pitch) / 2
  const y = b.y + (b.h - Math.ceil(n / cols) * pitch) / 2
  return Array.from({ length: n }, (_, i) => ({ x: x + ((i % cols) + 0.5) * pitch, y: y + (Math.floor(i / cols) + 0.5) * pitch, r: pitch * 0.36 }))
}

/** The space between two weeks, in dots. */
const WEEK_GAP = 0.6

/** The streak week by week: a dot for each day of it, in its weekday's place, as many weeks across as fit largest. */
export function runDots(run: string[], yoga: boolean, b: Box): Dot[] {
  const per = yoga ? 2 : 5
  const weeks: string[] = []
  const days = run.map((d) => {
    const monday = new Date(dayOf(d).getTime() - weekdayOf(d) * 86_400_000).toISOString()
    if (weeks[weeks.length - 1] !== monday) weeks.push(monday)
    return { week: weeks.length - 1, day: weekdayOf(d) - (yoga ? 5 : 0) }
  })
  let across = 1
  let pitch = 0
  for (let c = 1; c <= weeks.length; c++) {
    const each = Math.min(b.w / (c * per + (c - 1) * WEEK_GAP), b.h / Math.ceil(weeks.length / c), MOST)
    if (each > pitch) [across, pitch] = [c, each]
  }
  const x = b.x + (b.w - (across * per + (across - 1) * WEEK_GAP) * pitch) / 2
  const y = b.y + (b.h - Math.ceil(weeks.length / across) * pitch) / 2
  return days.map(({ week, day }) => ({
    x: x + ((week % across) * (per + WEEK_GAP) + day + 0.5) * pitch,
    y: y + (Math.floor(week / across) + 0.5) * pitch,
    r: pitch * 0.38,
  }))
}

export type MonthDot = Dot & { state: 'trained' | 'untimed' | 'rest' }

/** The month as a calendar, Monday first. A trained day's area is its minutes against the month's longest day. */
export function monthDots(m: Month, b: Box): MonthDot[] {
  const rows = Math.ceil((m.lead + m.days.length) / 7)
  const pitch = Math.min(b.w / 7, b.h / rows)
  const x = b.x + (b.w - 7 * pitch) / 2
  const y = b.y + (b.h - rows * pitch) / 2
  const most = Math.max(60, ...m.days.map((d) => d ?? 0))
  return m.days.map((min, i) => {
    const at = { x: x + (((m.lead + i) % 7) + 0.5) * pitch, y: y + (Math.floor((m.lead + i) / 7) + 0.5) * pitch }
    if (min === undefined) return { ...at, r: pitch * 0.07, state: 'rest' }
    if (min === null) return { ...at, r: pitch * 0.22, state: 'untimed' }
    // A very short visit still shows.
    return { ...at, r: pitch * Math.max(0.14, 0.46 * Math.sqrt(min / most)), state: 'trained' }
  })
}

// ---- The barbell ----

/** A plate seen from the side, in the drawing's own units: how tall and how thick. */
const PLATE: Record<number, [number, number]> = { 25: [560, 92], 20: [520, 82], 15: [468, 72], 10: [408, 60], 5: [296, 48], 2.5: [228, 38], 1.25: [180, 30] }

/** A barbell from the side, fitted in the box: pill shapes, each plate on both sides. */
export function barbell(side: number[], b: Box) {
  const [shaft, collar, gap, tip] = [290, 28, 8, 70]
  const loaded = side.reduce((s, p) => s + PLATE[p][1] + gap, 0)
  const half = shaft + collar + gap + loaded + tip
  const k = Math.min(b.w / (2 * half), b.h / PLATE[25][0], 1.4)
  const cx = b.x + b.w / 2
  const cy = b.y + b.h / 2
  const pill = (from: number, w: number, h: number, mirror: boolean): Box =>
    ({ x: cx + (mirror ? -(from + w) : from) * k, y: cy - (h / 2) * k, w: w * k, h: h * k })
  const bar: Box[] = [pill(-half, 2 * half, 40, false), pill(shaft, collar, 112, true), pill(shaft, collar, 112, false)]
  const discs: (Box & { kg: number })[] = []
  let from = shaft + collar + gap
  for (const p of side) {
    const [h, w] = PLATE[p]
    discs.push({ ...pill(from, w, h, true), kg: p }, { ...pill(from, w, h, false), kg: p })
    from += w + gap
  }
  return { bar, discs }
}
