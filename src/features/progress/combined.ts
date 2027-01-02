// Pure maths for the graph of all measurements together. No imports, so it is tested on its own.

export type Reading = { date: string; value: number }

/** Each reading as the percent change from the first one. One reading gives no line. */
export function percentSince(points: Reading[]) {
  const first = points[0]?.value
  if (points.length < 2 || !first) return []
  return points.map((p) => ({ date: p.date, pct: ((p.value - first) / first) * 100 }))
}

/** The last reading on or before the date. `points` are oldest first. */
export const valueAt = (points: Reading[], date: string): Reading | undefined => points.filter((p) => p.date <= date).pop()

/** Every date with a reading, once, oldest first. */
export const allDates = (series: Reading[][]) => [...new Set(series.flatMap((s) => s.map((p) => p.date)))].sort()

/** A smooth line through the points. Flat handles halfway between two readings: the curve never dips past a value nobody measured. */
export const smoothPath = (xy: (readonly [number, number])[]) => xy.reduce((d, [x, y], i) => {
  if (i === 0) return `M${x} ${y}`
  const [x0, y0] = xy[i - 1]
  const mid = (x0 + x) / 2
  return `${d} C${mid} ${y0} ${mid} ${y} ${x} ${y}`
}, '')

/** Moves label heights apart to at least `gap`, keeping their order, between `min` and `max`. */
export function spread(ys: number[], gap: number, min: number, max: number) {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a] - ys[b])
  const out = [...ys]
  order.forEach((i, n) => { out[i] = Math.max(ys[i], n ? out[order[n - 1]] + gap : min) })
  for (let n = order.length - 1; n >= 0; n--) {
    const i = order[n]
    out[i] = Math.min(out[i], n === order.length - 1 ? max : out[order[n + 1]] - gap)
  }
  return out
}
