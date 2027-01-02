import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Block } from '@/components/kit/Block'
import type { Tone } from '@/components/kit/types'
import { buzz } from '@/lib/motion'
import { allDates, percentSince, smoothPath, spread, valueAt, type Reading } from './combined'
import { goalProgress } from './goal'
import { shortDay, type ParamKey } from './progress-api'

/** Room for the dots at the line ends. */
const PAD = 12
/** Room for the names at the line ends on the right. */
const RIGHT = 80

/** Each measurement keeps its own colour, whichever others have readings: its line, its name on the graph and its tile. */
const LOOK: Record<ParamKey, { short: string; tone: Tone; line: string }> = {
  weight_kg: { short: 'Weight', tone: 'blue', line: 'var(--series-1)' },
  bicep_cm: { short: 'Bicep', tone: 'orange', line: 'var(--series-2)' },
  leg_cm: { short: 'Thigh', tone: 'lilac', line: 'var(--series-3)' },
  mid_abs_cm: { short: 'Abs', tone: 'yellow', line: 'var(--series-4)' },
  waist_cm: { short: 'Waist', tone: 'pink', line: 'var(--series-5)' },
  chest_cm: { short: 'Chest', tone: 'brown', line: 'var(--series-6)' },
}

const pctText = (n: number) => {
  const r = Math.abs(n) < 10 ? Math.round(n * 10) / 10 : Math.round(n)
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}%`
}

/** All measurements on one graph, as percent change since each one's first reading (kg and cm cannot share a scale).
 *  A finger or the mouse along it picks a date and the tiles below show each real value. A tile opens its measurement.
 *  Weight leads on its own, larger tile. `children`: the page's buttons, beside the graph where there is room. */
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
  const x = (d: string) => PAD + ((Date.parse(d) - t0) / span) * Math.max(0, width - PAD - RIGHT)
  const all = lines.flatMap((l) => l.pct.map((p) => p.pct))
  const high = Math.max(0, ...all)
  const low = Math.min(0, ...all)
  const y = (v: number) => (high === low ? HEIGHT / 2 : PAD + ((high - v) / (high - low)) * (HEIGHT - PAD * 2))
  const labelY = spread(lines.map((l) => y(l.pct[l.pct.length - 1].pct)), 28, PAD, HEIGHT - PAD)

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
            className="relative cursor-crosshair touch-pan-y select-none rounded-[var(--radius-md)]" style={{ height: HEIGHT }}>
            {width > 0 && (
              <>
                <svg width={width} height={HEIGHT} aria-hidden="true" className="block overflow-visible" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  {picked !== null && <line x1={x(date)} x2={x(date)} y1={PAD} y2={HEIGHT - PAD} stroke="var(--text)" strokeOpacity={0.12} strokeWidth={24} />}
                  {/* Where every line started. */}
                  <path d={`M${PAD} ${y(0)} H${width - RIGHT}`} stroke="var(--text)" strokeOpacity={0.28} strokeWidth={3} strokeDasharray="0 8" />
                  {lines.map((l) => {
                    const last = l.pct[l.pct.length - 1]
                    const on = picked === null ? last : l.pct.findLast((p) => p.date === date)
                    return (
                      <g key={l.key} stroke={LOOK[l.key].line}>
                        {/* Dots carry the last reading on to today's end of the graph. */}
                        {last.date !== dates[end] && <path d={`M${x(last.date)} ${y(last.pct)} H${width - RIGHT}`} strokeWidth={3} strokeDasharray="0 8" className="chart-fade" />}
                        <path d={smoothPath(l.pct.map((p) => [x(p.date), y(p.pct)]))} strokeWidth={4} pathLength={1} className="chart-draw" />
                        {on && <circle cx={x(on.date)} cy={y(on.pct)} r={6} fill={LOOK[l.key].line} stroke="none" />}
                      </g>
                    )
                  })}
                </svg>
                {lines.map((l, n) => (
                  <span key={l.key} aria-hidden="true" className={`kit-tone-${LOOK[l.key].tone} kit-block absolute right-0 -translate-y-1/2 rounded-full px-2 text-sm font-bold leading-6`} style={{ top: labelY[n] }}>{LOOK[l.key].short}</span>
                ))}
              </>
            )}
          </div>
          <p aria-hidden="true" className="mt-2 flex justify-between text-base text-muted-foreground" style={{ paddingRight: RIGHT }}><span>{shortDay(dates[0])}</span><span>{shortDay(dates[end])}</span></p>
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
                <Block tone={LOOK[s.key].tone} label={s.label} onOpen={() => onPick(s.key)} className="h-full" figure={v ? String(v.value) : '–'} unit={v && s.unit} note={under(s)} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
