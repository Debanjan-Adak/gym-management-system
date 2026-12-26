// The numbers behind the kit's pictures. Pure functions, so they can be tested without a browser.

const finite = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v)
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

/** Width of a figure in em of its own font size, using the dot font's widths (as in Figure.tsx): digits and capitals 0.62,
 *  punctuation 0.3, the body-font rupee sign, percent and unit words narrower. `unit` is the small word after it. */
export function figureEms(value: string, unit = ''): number {
  let ems = 0.05
  for (const c of value) {
    if (c === '₹') ems += 0.62
    else if (c === '%') ems += 0.65
    else if (/[a-z]/.test(c)) ems += 0.25
    else if (/[.,: ]/.test(c)) ems += 0.3
    else ems += 0.64
  }
  if (unit) ems += 0.14 + unit.length * (/\d/.test(unit) ? 0.29 : 0.2)
  return Math.round(ems * 100) / 100
}

/** Money for a small tile, where a long amount would shrink the number: "₹11,84,700" becomes "₹11.8" and "L". The full amount stays in
 *  the tile's accessible name and on the page it opens. Anything under ₹10,000, or not money, is left alone. */
export function shortMoney(figure: string): { figure: string; unit?: string } {
  const m = /^(-?)₹([\d,]+)$/.exec(figure)
  const n = m ? Number(m[2].replaceAll(',', '')) : 0
  if (!m || n < 10_000) return { figure }
  // 99,950 and up rounds to 100.0 K, so it is already written in lakhs; the same at a crore.
  const [per, unit, places] = n >= 99_99_500 ? [1_00_00_000, 'Cr', 2] : n >= 99_950 ? [1_00_000, 'L', n >= 10_00_000 ? 1 : 2] : [1000, 'K', 1]
  return { figure: `${m[1]}₹${Number((n / per).toFixed(places))}`, unit: unit as string }
}

/** Width in em every money tile of a row shares, so a short "₹3,100" and a "₹11.8 L" get one number size. */
export const MONEY_EMS = 3.55

export type Bar = {
  /** 'none' is a missing value: nothing is drawn but a dash. */
  kind: 'up' | 'down' | 'zero' | 'none'
  /** Percent of the plot height, from its bottom. */
  bottom: number
  height: number
}

/** Bars around a shared zero line: positive values rise from it, negative ones hang below it. */
export function pillBars(values: (number | null | undefined)[]): { base: number; bars: Bar[] } {
  const known = values.filter(finite)
  const max = Math.max(0, ...known)
  const min = Math.min(0, ...known)
  const range = max - min || 1
  const base = ((0 - min) / range) * 100
  const bars = values.map((v): Bar => {
    if (!finite(v)) return { kind: 'none', bottom: base, height: 0 }
    const height = (Math.abs(v) / range) * 100
    if (v > 0) return { kind: 'up', bottom: base, height }
    if (v < 0) return { kind: 'down', bottom: base - height, height }
    return { kind: 'zero', bottom: base, height: 0 }
  })
  return { base, bars }
}

/** Which of `count` short labels are written under a chart. Past seven, only every nth, so they never collide; the
 *  highlighted one is always written and its near neighbours give way to it. */
export function shownLabels(count: number, highlight = -1, most = 7): boolean[] {
  const step = Math.max(1, Math.ceil(count / most))
  return Array.from({ length: count }, (_, i) => i === highlight || (i % step === 0 && (highlight < 0 || Math.abs(i - highlight) >= step)))
}

/** Dots per column: `per` is how much one dot stands for (a whole number), and any count above zero gets at least one. */
export function dotCounts(values: (number | null | undefined)[], maxDots = 6): { per: number; counts: number[] } {
  const max = Math.max(0, ...values.filter(finite))
  const per = Math.max(1, Math.ceil(max / maxDots))
  const counts = values.map((v) => (finite(v) && v > 0 ? Math.min(maxDots, Math.max(1, Math.round(v / per))) : 0))
  return { per, counts }
}

/** Segment widths and the marker position, in percent of the bar. The bar stands for `total` (a goal); if the segments
 *  or the marker go past it, the bar stands for them instead, so nothing runs off the end. */
export function splitBar(values: (number | null | undefined)[], total?: number, marker?: number): { widths: number[]; marker: number | null } {
  const parts = values.map((v) => (finite(v) && v > 0 ? v : 0))
  const sum = parts.reduce((a, b) => a + b, 0)
  const whole = Math.max(finite(total) ? total : 0, sum, finite(marker) ? marker : 0)
  if (whole <= 0) return { widths: parts.map(() => 0), marker: null }
  return { widths: parts.map((v) => (v / whole) * 100), marker: finite(marker) ? clamp01(marker / whole) * 100 : null }
}

/** The bar as `count` dots: each dot holds the index of its segment, or -1 for what is left. Any amount above zero gets
 *  at least one dot, what is left included, so 99% never looks finished. */
export function segmentDots(widths: number[], count: number): number[] {
  const rest = 100 - widths.reduce((a, b) => a + b, 0)
  const shares = [...widths, rest > 0.001 ? rest : 0].map((w) => (w / 100) * count)
  const dots = shares.map((s) => (s > 0 ? Math.max(1, Math.floor(s)) : 0))
  const used = () => dots.reduce((a, b) => a + b, 0)
  const pick = (score: (i: number) => number) => shares.reduce((best, _, i) => (score(i) > score(best) ? i : best), 0)
  while (used() < count) dots[pick((i) => (shares[i] > 0 ? shares[i] - dots[i] : -Infinity))]++
  while (used() > count) dots[pick((i) => (dots[i] > 1 ? dots[i] - shares[i] : -Infinity))]--
  return dots.flatMap((n, i) => Array<number>(n).fill(i === widths.length ? -1 : i))
}

/** A progress ring. `fraction` is the arc drawn (0 to 1); `extra` is the second lap once past the goal; `percent` is the
 *  true figure, never capped. */
export function ringArc(value: number | null | undefined, max = 100): { fraction: number; extra: number; percent: number | null } {
  if (!finite(value) || !finite(max) || max <= 0) return { fraction: 0, extra: 0, percent: null }
  const ratio = value / max
  return { fraction: clamp01(ratio), extra: clamp01(ratio - 1), percent: Math.round(ratio * 100) }
}

/** Whole percents that add up to 100 (largest remainder). All zero when there is nothing. */
export function percents(values: number[]): number[] {
  const sum = values.reduce((a, b) => a + b, 0)
  if (sum <= 0) return values.map(() => 0)
  const exact = values.map((v) => (v / sum) * 100)
  const out = exact.map(Math.floor)
  const left = 100 - out.reduce((a, b) => a + b, 0)
  exact.map((e, i) => [e - out[i], i]).sort((a, b) => b[0] - a[0]).slice(0, left).forEach(([, i]) => out[i]++)
  return out
}

/** The outline of each slice of a pie, clockwise from the top, in a 100 by 100 box. A single share is a full circle. */
export function piePaths(values: number[], r = 50): string[] {
  const sum = values.reduce((a, b) => a + b, 0)
  const at = (turn: number) => `${+(50 + r * Math.sin(turn * 2 * Math.PI)).toFixed(2)} ${+(50 - r * Math.cos(turn * 2 * Math.PI)).toFixed(2)}`
  let from = 0
  return values.map((v) => {
    const start = from
    const part = v / sum
    from += part
    if (part === 1) return `M50 ${50 - r}A${r} ${r} 0 1 1 50 ${50 + r}A${r} ${r} 0 1 1 50 ${50 - r}Z`
    return `M50 50L${at(start)}A${r} ${r} 0 ${part > 0.5 ? 1 : 0} 1 ${at(from)}Z`
  })
}

/** At most three shares, biggest first: past three methods, the two biggest and "Other" with the rest added up. A method
 *  already called "Other" goes into that sum, so the name is never there twice. */
export function threeShares(shares: { label: string; value: number }[]): { label: string; value: number }[] {
  const sorted = [...shares].sort((a, b) => b.value - a.value)
  if (sorted.length <= 3) return sorted
  const two = sorted.filter((s) => s.label !== 'Other').slice(0, 2)
  const rest = sorted.filter((s) => !two.includes(s)).reduce((sum, s) => sum + s.value, 0)
  return [...two, { label: 'Other', value: rest }].sort((a, b) => b.value - a.value)
}
