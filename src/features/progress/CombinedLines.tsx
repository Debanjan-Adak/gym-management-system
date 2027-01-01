import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Block } from '@/components/kit/Block'
import { DotText } from '@/components/shared/Figure'
import { buzz } from '@/lib/motion'
import { allDates, percentSince, spread, valueAt, type Reading } from './combined'
import { goalProgress } from './goal'
import { shortDay, type ParamKey } from './progress-api'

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
 *  A finger or the mouse along it picks a date and the key below shows each real value. The key opens one measurement.
 *  Weight leads on its own card, in its line's blue. `children`: the page's buttons, beside the graph where there is room. */
export function CombinedLines({ series, goal, onPick, children }: {
  goal: number | null; children?: ReactNode
  series: { key: ParamKey; label: string; unit: string; points: Reading[] }[]; onPick: (key: ParamKey) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  // Taller where the graph is wide.
  const HEIGHT = width > 480 ? 320 : 224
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
  const under = (s: (typeof series)[number]) => {
    const v = valueAt(s.points, date)
    if (!v) return 'Not yet measured'
    if (s.points.length === 1) return 'One reading'
    return v.date !== date && picked !== null ? `From ${shortDay(v.date)}` : pctText(((v.value - s.points[0].value) / s.points[0].value) * 100)
  }
  const weight = series.find((s) => s.key === 'weight_kg')
  const rest = series.filter((s) => s !== weight)
  const now = weight && valueAt(weight.points, date)
  const spoken = series.map((s) => {
    const v = valueAt(s.points, date)
    return v ? `${s.label} ${v.value} ${s.unit}` : ''
  }).filter(Boolean).join(', ')

  return (
    <section aria-label="All measurements" className="@container flex flex-col gap-[var(--tile-gap)]">
      <div className={`grid gap-[var(--tile-gap)] ${weight || children ? '@3xl:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]' : ''}`}>
        <div className="kit-tone-ink kit-card flex min-w-0 flex-col gap-4 rounded-[var(--radius-lg)] p-4">
      <div>
        <h2 className="text-lg font-extrabold leading-6">All measurements</h2>
        <p className="kit-note mt-1 text-base">
          {!drawn ? 'A line needs two readings.' : picked === null ? 'Change since each first reading' : `${shortDay(date)}, change since each first reading`}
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
        </div>
        {(weight || children) && (
          <div className="flex min-w-0 flex-col gap-[var(--tile-gap)] @max-3xl:contents">
            {weight && (
              <Block tone="blue" size="wide" label={weight.label} onOpen={() => onPick(weight.key)} className="grow @max-3xl:order-first"
                figure={now ? String(now.value) : '–'} unit={now ? weight.unit : undefined}
                note={!now ? 'Not yet measured' : goal ? goalProgress(weight.points[0].value, now.value, goal).text : under(weight)} />
            )}
            {children}
          </div>
        )}
      </div>
      {rest.length > 0 && (
        <ul className="grid grid-cols-2 gap-[var(--tile-gap)] @3xl:auto-cols-fr @3xl:grid-flow-col @3xl:grid-cols-none">
          {rest.map((s) => {
            const v = valueAt(s.points, date)
            return (
              <li key={s.key} className="min-w-0 @max-3xl:last:odd:col-span-2">
                <button type="button" onClick={() => onPick(s.key)} className="kit-tone-ink kit-card kit-press flex w-full flex-col rounded-[var(--radius-lg)] p-4 text-left">
                  <span className="flex min-h-6 items-center gap-2 text-base font-bold leading-5">
                    <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ background: LOOK[s.key].color }} />{s.label}
                  </span>
                  <span className="block pt-4"><span className="dot-num whitespace-nowrap text-[2.25rem] leading-none"><DotText value={v ? String(v.value) : '–'} />{v && <span className="unit">{s.unit}</span>}</span></span>
                  <span className="kit-note mt-2 text-base leading-6 tabular-nums">{under(s)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
