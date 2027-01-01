import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { buzz } from '@/lib/motion'
import { allDates, percentSince, spread, valueAt, type Reading } from './combined'
import { shortDay, type ParamKey } from './progress-api'

const HEIGHT = 224
const TOP = 12
/** Room for the percent on the left and the names at the line ends on the right. */
const LEFT = 52
const RIGHT = 72

/** Each measurement keeps its own colour, whichever others have readings. */
const LOOK: Record<ParamKey, { short: string; color: string }> = {
  weight_kg: { short: 'Weight', color: 'var(--series-1)' },
  bicep_cm: { short: 'Bicep', color: 'var(--series-2)' },
  leg_cm: { short: 'Thigh', color: 'var(--series-3)' },
  mid_abs_cm: { short: 'Abs', color: 'var(--series-4)' },
  waist_cm: { short: 'Waist', color: 'var(--series-5)' },
  chest_cm: { short: 'Chest', color: 'var(--series-6)' },
}

const pctText = (n: number) => {
  const r = Math.abs(n) < 10 ? Math.round(n * 10) / 10 : Math.round(n)
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}%`
}

/** All measurements on one graph, as percent change since each one's first reading (kg and cm cannot share a scale).
 *  A finger or the mouse along it picks a date and the key below shows each real value. The key opens one measurement. */
export function CombinedLines({ series, onPick }: {
  series: { key: ParamKey; label: string; unit: string; points: Reading[] }[]; onPick: (key: ParamKey) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const lines = series.map((s) => ({ ...s, pct: percentSince(s.points) })).filter((s) => s.pct.length > 0)
  const drawn = lines.length > 0
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [drawn])

  const dates = allDates(series.map((s) => s.points))
  const end = dates.length - 1
  const at = picked === null ? end : Math.min(picked, end)
  const date = dates[at]

  const t0 = Date.parse(dates[0])
  const span = Date.parse(dates[end]) - t0 || 1
  const x = (d: string) => LEFT + ((Date.parse(d) - t0) / span) * Math.max(0, width - LEFT - RIGHT)
  const all = lines.flatMap((l) => l.pct.map((p) => p.pct))
  const high = Math.max(0, ...all)
  const low = Math.min(0, ...all)
  const y = (v: number) => (high === low ? HEIGHT / 2 : TOP + ((high - v) / (high - low)) * (HEIGHT - TOP * 2))
  const labelY = spread(lines.map((l) => y(l.pct[l.pct.length - 1].pct)), 20, TOP, HEIGHT - TOP)

  const pick = (i: number) => {
    if (i === at) return
    buzz(5)
    setPicked(i === end ? null : i)
  }
  const near = (e: MouseEvent<HTMLDivElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left
    pick(dates.reduce((best, d, i) => (Math.abs(x(d) - px) < Math.abs(x(dates[best]) - px) ? i : best), 0))
  }
  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: end }[e.key]
    if (to === undefined) return
    e.preventDefault()
    pick(Math.max(0, Math.min(end, to)))
  }
  const spoken = series.map((s) => {
    const v = valueAt(s.points, date)
    return v ? `${s.label} ${v.value} ${s.unit}` : ''
  }).filter(Boolean).join(', ')

  return (
    <section aria-label="All measurements" className="@container flex flex-col gap-4 py-2">
      <div>
        <h2 className="text-lg font-extrabold leading-6">All measurements</h2>
        <p className="mt-2 text-base text-muted-foreground">
          {!drawn ? 'A line needs two readings.' : picked === null ? 'Percent change since each first reading.' : `${shortDay(date)}, change since each first reading.`}
        </p>
      </div>
      {drawn && (
        <div>
          <div ref={box} data-no-swipe role="slider" tabIndex={0} aria-label="All measurements by date" aria-valuemin={0} aria-valuemax={end} aria-valuenow={at}
            aria-valuetext={`${shortDay(date)}, ${spoken}`}
            onClick={near} onPointerDown={near} onPointerMove={near} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null) }} onKeyDown={onKey}
            className="cursor-crosshair touch-pan-y select-none rounded-[var(--radius-md)]" style={{ height: HEIGHT }}>
            {width > 0 && (
              <svg width={width} height={HEIGHT} aria-hidden="true" className="block overflow-visible text-base">
                <line x1={LEFT} x2={width - RIGHT} y1={y(0)} y2={y(0)} stroke="var(--chart-guide)" strokeDasharray="4 4" />
                {[high, 0, low].filter((v, i) => i === 1 || Math.abs(y(v) - y(0)) >= 20).map((v) => (
                  <text key={v} x={0} y={y(v)} dominantBaseline="central" fill="var(--text-muted)">{pctText(v)}</text>
                ))}
                {picked !== null && <line x1={x(date)} x2={x(date)} y1={0} y2={HEIGHT} stroke="var(--chart-grid)" />}
                {lines.map((l, n) => (
                  <g key={l.key} style={{ color: LOOK[l.key].color }}>
                    <path d={l.pct.map((p, i) => `${i ? 'L' : 'M'}${x(p.date)} ${y(p.pct)}`).join(' ')} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="chart-draw" />
                    {l.pct.map((p, i) => (i === l.pct.length - 1 || l.pct.length < 12) && <circle key={i} cx={x(p.date)} cy={y(p.pct)} r={4} fill="currentColor" />)}
                    {picked !== null && l.pct.filter((p) => p.date === date).map((p, i) => <circle key={i} cx={x(p.date)} cy={y(p.pct)} r={6} fill="currentColor" />)}
                    <circle cx={width - RIGHT + 12} cy={labelY[n]} r={4} fill="currentColor" />
                    <text x={width - RIGHT + 20} y={labelY[n]} dominantBaseline="central" fill="var(--text)">{LOOK[l.key].short}</text>
                  </g>
                ))}
              </svg>
            )}
          </div>
          <p aria-hidden="true" className="mt-2 flex justify-between text-base text-muted-foreground" style={{ paddingLeft: LEFT, paddingRight: RIGHT }}><span>{shortDay(dates[0])}</span><span>{shortDay(dates[end])}</span></p>
        </div>
      )}
      <ul className="grid grid-cols-2 gap-2 @xl:grid-cols-3 @4xl:grid-cols-6">
        {series.map((s) => {
          const v = valueAt(s.points, date)
          const first = s.points[0]
          const under = !v ? 'Not yet measured'
            : s.points.length === 1 ? 'One reading'
              : v.date !== date && picked !== null ? `From ${shortDay(v.date)}`
                : pctText(((v.value - first.value) / first.value) * 100)
          return (
            <li key={s.key} className="min-w-0">
              <button type="button" onClick={() => onPick(s.key)} className="kit-tone-ink kit-card kit-press flex min-h-11 w-full flex-col rounded-[var(--radius-md)] px-3 py-2 text-left">
                <span className="flex items-center gap-2 text-base font-bold leading-6">
                  <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: LOOK[s.key].color }} />{s.label}
                </span>
                <span className="text-xl font-bold leading-7 tabular-nums">{v ? `${v.value} ${s.unit}` : '–'}</span>
                <span className="kit-note text-base leading-6 tabular-nums">{under}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
