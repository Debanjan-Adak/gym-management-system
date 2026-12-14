// Small charts that live inside a tile, next to its figure (idea from the Corbel dashboard's KPI tiles). They draw in
// the tile's own text colour (currentColor), so the same chart works on an orange, yellow, white or dark tile. They draw
// in once when they appear (no counting numbers); reduced motion shows them finished.

/** A small trend line in the tile's text colour (currentColor): a smooth curve through the points (Catmull-Rom), a flat
 *  tint under it, and the latest point as a dot with a soft halo. Flat fills only, no gradient (design/test/DESIGN.md).
 *  The line traces in, then the fill and the dot fade in. */
export function Spark({ values, className = 'h-10 w-[84px]' }: { values: number[]; className?: string }) {
  if (values.length < 2) return null
  const lo = Math.min(...values) * 0.9
  const hi = Math.max(...values)
  const xy = values.map((v, i) => [6 + i * (72 / (values.length - 1)), 32 - ((v - lo) / (hi - lo || 1)) * 26] as const)
  // Catmull-Rom to cubic Bezier: cp1 = p1 + (p2 - p0) / 6, cp2 = p2 - (p3 - p1) / 6.
  const at = (i: number) => xy[Math.max(0, Math.min(xy.length - 1, i))]
  const f = (n: number) => n.toFixed(1)
  const line = xy.reduce((d, [x, y], i) => {
    if (i === 0) return `M${f(x)} ${f(y)}`
    const [x0, y0] = at(i - 2), [x1, y1] = at(i - 1), [x3, y3] = at(i + 1)
    return `${d} C${f(x1 + (x - x0) / 6)} ${f(y1 + (y - y0) / 6)} ${f(x - (x3 - x1) / 6)} ${f(y - (y3 - y1) / 6)} ${f(x)} ${f(y)}`
  }, '')
  const [ex, ey] = xy[xy.length - 1]
  return (
    <svg viewBox="0 0 84 40" aria-hidden="true" className={`overflow-visible ${className}`}>
      <path d={`${line} L${f(ex)} 40 L6 40 Z`} fill="currentColor" fillOpacity={0.12} className="chart-fade" />
      <path d={line} fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="chart-draw" />
      <g className="chart-fade">
        <circle cx={ex} cy={ey} r={6} fill="currentColor" fillOpacity={0.22} />
        <circle cx={ex} cy={ey} r={3.2} fill="currentColor" />
      </g>
    </svg>
  )
}

/** Bars in shallow wells, oldest first; the last bar (now) is solid, the rest half strength. */
export function MiniBars({ values, className = 'h-12 w-24' }: { values: number[]; className?: string }) {
  if (values.length === 0) return null
  const max = Math.max(1, ...values)
  return (
    <span aria-hidden="true" className={`flex items-stretch gap-[3px] ${className}`}>
      {values.map((v, i) => (
        <span key={i} className="relative flex-1 overflow-hidden rounded-[4px] bg-current/10">
          <span
            className={`chart-grow absolute inset-x-0 bottom-0 rounded-[4px] bg-current ${i === values.length - 1 ? '' : 'opacity-45'}`}
            style={{ height: `${Math.max(6, (v / max) * 100)}%`, animationDelay: `${i * 50}ms` }}
          />
        </span>
      ))}
    </span>
  )
}

/** A tile chart with its range named underneath ("Jul" … "Dec", the latest bold), so a glance says what it covers. */
export function TileTrend({ from, to, children }: { from: string; to: string; children: React.ReactNode }) {
  return (
    <span className="flex flex-col items-stretch">
      {children}
      <span className="mt-1 flex justify-between text-[0.75rem] leading-none">
        <span className="opacity-70">{from}</span>
        <span className="font-extrabold">{to}</span>
      </span>
    </span>
  )
}
