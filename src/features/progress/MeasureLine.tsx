import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react'
import { DotText } from '@/components/shared/Figure'
import { buzz } from '@/lib/motion'
import { goalProgress, signed } from './goal'
import { shortDay } from './progress-api'

const HEIGHT = 160
/** Room at the edges for the picked dot and its halo. */
const PAD = 12

/** One measurement over time, bare on the page: the figure, one short line, and the readings as a line. A finger or the mouse along the
 *  line picks a reading and the figure follows it. Spaced by date, so a long gap looks long. `points` must not be empty, oldest first.
 *  `swipes`: inside a pager, where a finger along it turns the page, so a tap picks the reading.
 *  `best`: the figure to show while no reading is picked, instead of the last one. */
export function MeasureLine({ label, unit, points, goal, swipes, best, note: noteFor, format = String }: {
  label: string; unit: string; points: { date: string; value: number }[]; goal?: number | null; swipes?: boolean; best?: number
  /** The line under the figure for the reading shown, instead of the change since the first one. */
  note?: (at: number) => string; format?: (value: number) => string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [points.length])
  useEffect(() => setPicked(null), [label, points.length])

  const end = points.length - 1
  const at = picked === null ? end : Math.min(picked, end)
  const shown = points[at]
  const resting = best !== undefined && picked === null
  const figure = resting ? best : shown.value
  const since = signed(figure - points[0].value, unit)
  const note = noteFor ? noteFor(at) : !resting && (at !== end || best !== undefined) ? `${shortDay(shown.date)}${at > 0 ? `, ${since}` : ', first reading'}`
    : end === 0 ? 'First reading'
      : goal ? goalProgress(points[0].value, shown.value, goal).text : `${since} so far`

  const times = points.map((p) => Date.parse(p.date))
  const values = points.map((p) => p.value)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const xy = points.map((p, i) => [
    PAD + ((times[i] - times[0]) / (times[end] - times[0] || 1)) * (width - PAD * 2),
    high === low ? HEIGHT / 2 : PAD + ((high - p.value) / (high - low)) * (HEIGHT - PAD * 2),
  ] as const)
  // Flat handles halfway between two readings: the curve never dips past a value nobody measured.
  const line = xy.reduce((d, [x, y], i) => {
    if (i === 0) return `M${x} ${y}`
    const [x0, y0] = xy[i - 1]
    const mid = (x0 + x) / 2
    return `${d} C${mid} ${y0} ${mid} ${y} ${x} ${y}`
  }, '')

  const pick = (i: number) => {
    if (i === at) return
    buzz(5)
    setPicked(i === end && best === undefined ? null : i)
  }
  const near = (e: MouseEvent<HTMLDivElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left
    pick(xy.reduce((best, p, i) => (Math.abs(p[0] - x) < Math.abs(xy[best][0] - x) ? i : best), 0))
  }
  const follow = (e: PointerEvent<HTMLDivElement>) => { if (!swipes || e.pointerType === 'mouse') near(e) }
  const onKey = (e: KeyboardEvent) => {
    const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: end }[e.key]
    if (to === undefined) return
    e.preventDefault()
    pick(Math.max(0, Math.min(end, to)))
  }

  return (
    <section aria-label={label} className="flex flex-col gap-4 py-2">
      <div>
        <h2 className="text-lg font-extrabold leading-6">{label}</h2>
        <div className="pt-6"><p className="dot-num text-[length:min(4.5rem,72px)] leading-none"><DotText value={format(figure)} /><span className="unit">{unit}</span></p></div>
        <p className="mt-4 text-base text-muted-foreground">{note}</p>
      </div>
      {end > 0 && (
        <div>
          <div ref={box} data-no-swipe role="slider" tabIndex={0} aria-label={`${label} by date`} aria-valuemin={0} aria-valuemax={end} aria-valuenow={at}
            aria-valuetext={`${shortDay(shown.date)}, ${format(shown.value)} ${unit}`}
            onClick={near} onPointerDown={follow} onPointerMove={follow} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setPicked(null) }} onKeyDown={onKey}
            className={`cursor-crosshair select-none rounded-[var(--radius-md)] text-accent ${swipes ? '' : 'touch-pan-y'}`} style={{ height: HEIGHT }}>
            {width > 0 && (
              <svg key={label} width={width} height={HEIGHT} aria-hidden="true" className="block overflow-visible">
                <path d={`${line} L${xy[end][0]} ${HEIGHT} L${PAD} ${HEIGHT} Z`} fill="currentColor" fillOpacity={0.12} className="chart-fade" />
                <path d={line} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="chart-draw" />
                <g className="chart-fade">
                  {end < 12 && xy.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={3} fill="currentColor" />)}
                  <g className="line-dot" style={{ transform: `translate(${xy[at][0]}px, ${xy[at][1]}px)` }}>
                    <circle r={12} fill="currentColor" fillOpacity={0.24} />
                    <circle r={6} fill="currentColor" />
                  </g>
                </g>
              </svg>
            )}
          </div>
          <p aria-hidden="true" className="mt-2 flex justify-between text-base text-muted-foreground"><span>{shortDay(points[0].date)}</span><span>{shortDay(points[end].date)}</span></p>
        </div>
      )}
    </section>
  )
}
