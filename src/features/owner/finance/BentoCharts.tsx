import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { formatINR } from '@/lib/format'

// Money charts in the widget-tile style of md/design/test/DESIGN.md: each chart fills its tile and is drawn in that
// tile's own ink (currentColor), with supporting tones mixed from the ink (tracks 10-24%). Hover answers back: the
// line shows a guide and a readout, the gauge's ticks wave, the dots ripple out from the pointer, the rings focus
// from their legend. Round dots throughout (the app's design language). Motion stops under reduced motion.

type Month = { month: string; collected: number; expenses: number; net: number; target: number | null }

const monthShort = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })
const monthLong = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const trim = (n: number) => n.toFixed(1).replace(/\.0$/, '')
const compact = (v: number) => (v >= 100_000 ? `₹${trim(v / 100_000)}L` : v >= 1000 ? `₹${trim(v / 1000)}k` : `₹${Math.round(v)}`)
const niceMax = (v: number) => {
  if (v <= 0) return 1000
  const p = 10 ** Math.floor(Math.log10(v))
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * p >= v * 1.05) ?? 10) * p
}
const ink = (pct: number) => `color-mix(in oklab, currentColor ${pct}%, transparent)`

/** A smooth curve through the points: Catmull-Rom turned into cubic Beziers. */
function spline(xy: [number, number][]) {
  const at = (i: number) => xy[Math.max(0, Math.min(xy.length - 1, i))]
  const f = (n: number) => n.toFixed(1)
  return xy.reduce((d, [x, y], i) => {
    if (i === 0) return `M${f(x)} ${f(y)}`
    const [x0, y0] = at(i - 2), [x1, y1] = at(i - 1), [x3, y3] = at(i + 1)
    return `${d} C${f(x1 + (x - x0) / 6)} ${f(y1 + (y - y0) / 6)} ${f(x - (x3 - x1) / 6)} ${f(y - (y3 - y1) / 6)} ${f(x)} ${f(y)}`
  }, '')
}

/** Width of an element, kept current: SVG charts are drawn at their real pixel size, so strokes and dots never stretch. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** Money collected by month as a smooth line in the accent, net as a quiet dashed line, hairline gridlines. Pointing
 *  at the chart (or the arrow keys) moves a guide line and a dot to the nearest month and shows its numbers in the
 *  header readout. The line draws in once. */
export function ProfitLine({ rows }: { rows: Month[] }) {
  const first = rows.findIndex((r) => r.collected > 0 || r.expenses > 0)
  const data = first < 0 ? [] : rows.slice(first)
  const last = data.length - 1
  const [box, w] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  if (data.length === 0) return <p className="py-12 text-center text-sm opacity-70">No income or expenses yet</p>

  const at = hover ?? last
  const cur = data[at]
  const H = 220, TOP = 12, BOTTOM = 26, AXIS = 44
  const max = niceMax(Math.max(...data.map((d) => Math.max(d.collected, d.net))))
  const plot = Math.max(0, w - AXIS - 34)
  const x = (i: number) => AXIS + 14 + (last === 0 ? plot / 2 : (i * plot) / last)
  const y = (v: number) => TOP + (1 - Math.max(0, v) / max) * (H - TOP - BOTTOM)
  const line = spline(data.map((d, i) => [x(i), y(d.collected)]))
  const netLine = spline(data.map((d, i) => [x(i), y(d.net)]))
  const nearest = (clientX: number, rect: DOMRect) => Math.max(0, Math.min(last, Math.round(((clientX - rect.left - AXIS - 14) / (plot || 1)) * last)))
  const onKey = (e: KeyboardEvent) => {
    const n = e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowLeft' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1
    if (n < 0 || n > last) return
    e.preventDefault()
    setHover(n)
  }

  return (
    <div className="flex flex-col">
      <div className="mb-2 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.875rem] font-semibold">{monthLong(cur.month)}</p>
          <p className="truncate text-[0.8125rem] opacity-70">Net {formatINR(cur.net)} · Expenses {formatINR(cur.expenses)}</p>
        </div>
        <p className="dot-num whitespace-nowrap text-3xl leading-none text-accent lg:text-4xl" aria-live="polite">{formatINR(cur.collected)}</p>
      </div>
      <div ref={box} className="relative mt-auto w-full min-w-0" style={{ height: H }}>
        {w > 0 && (
          <svg
            width={w}
            height={H}
            viewBox={`0 0 ${w} ${H}`}
            role="img"
            tabIndex={0}
            aria-label="Collections by month. Use the arrow keys to read each month."
            className="absolute left-0 top-0 block touch-pan-y rounded-md outline-offset-2"
            onPointerMove={(e) => setHover(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
            onPointerDown={(e) => setHover(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
            onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHover(null) }}
            onKeyDown={onKey}
            onBlur={() => setHover(null)}
          >
            {[0, 1, 2, 3, 4].map((k) => {
              const gy = y((max * k) / 4)
              return (
                <g key={k}>
                  <line x1={AXIS} x2={w} y1={gy} y2={gy} stroke={ink(12)} strokeWidth={1} />
                  <text x={AXIS - 8} y={gy + 4} textAnchor="end" fontSize={11} fill={ink(55)}>{compact((max * k) / 4)}</text>
                </g>
              )
            })}
            {data.map((d, i) => (
              <text key={d.month} x={x(i)} y={H - 6} textAnchor="middle" fontSize={11} fontWeight={i === at ? 700 : 400} fill={i === at ? 'currentColor' : ink(55)}>
                {monthShort(d.month)}
              </text>
            ))}
            <path d={netLine} fill="none" stroke={ink(45)} strokeWidth={2} strokeDasharray="4 5" strokeLinecap="round" />
            <path d={line} fill="none" stroke="var(--accent)" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="chart-draw" />
            {/* Guide line and the dot on the month in focus, with a soft halo. */}
            <line x1={x(at)} x2={x(at)} y1={TOP} y2={H - BOTTOM} stroke={ink(28)} strokeWidth={1} strokeDasharray="3 4" className="transition-[x1,x2] duration-300" />
            {data.map((d, i) => (
              <circle key={d.month} cx={x(i)} cy={y(d.collected)} r={i === at ? 5 : 3} fill={i === at ? 'var(--card)' : 'var(--accent)'} stroke="var(--accent)" strokeWidth={i === at ? 3 : 0} className="chart-fade" />
            ))}
            <circle cx={x(at)} cy={y(cur.collected)} r={11} fill="var(--accent)" fillOpacity={0.22} className="pointer-events-none transition-[cx,cy] duration-300" />
          </svg>
        )}
      </div>
      <div className="mt-2 flex gap-4 text-[0.75rem] opacity-80">
        <span className="inline-flex items-center gap-2"><i className="h-1 w-4 rounded-full bg-accent" />Collected</span>
        <span className="inline-flex items-center gap-2"><i className="h-0 w-4 border-t-2 border-dashed border-current opacity-60" />Net</span>
      </div>
    </div>
  )
}

const TICKS = 41

/** This month's collections against the target: a half circle of fat round ticks, lit in the tile's ink up to the
 *  share collected, the rest faint, with a small ring where the lit part ends. The ticks wave on hover. */
export function TickGauge({ collected, target }: { collected: number; target: number }) {
  const share = Math.max(0, Math.min(1, collected / target))
  const lit = Math.round(share * (TICKS - 1))
  const pt = (i: number, r: number) => {
    const a = Math.PI - (i / (TICKS - 1)) * Math.PI
    return [120 + r * Math.cos(a), 124 - r * Math.sin(a)] as const
  }
  const [mx, my] = pt(lit, 112)
  return (
    <div className="gauge-wave mx-auto w-full max-w-80">
      <div className="relative">
      <svg viewBox="0 0 240 132" className="block h-auto w-full overflow-visible" role="img" aria-label={`${Math.round(share * 100)}% of this month's target collected`}>
        {Array.from({ length: TICKS }, (_, i) => {
          const [x1, y1] = pt(i, 74)
          const [x2, y2] = pt(i, 102)
          return (
            <line
              key={i}
              x1={x1} y1={y1} x2={x2} y2={y2}
              stroke="currentColor"
              strokeWidth={5.5}
              strokeLinecap="round"
              style={{ opacity: i <= lit ? 1 : 0.24, transition: 'opacity 300ms', '--d': `${i * 14}ms` } as CSSProperties}
            />
          )
        })}
        <circle cx={mx} cy={my} r={4.5} fill="none" stroke="currentColor" strokeWidth={2} />
      </svg>
      <b className="dot-num absolute inset-x-0 bottom-0 text-center text-4xl leading-none">{Math.round(share * 100)}<span className="ml-1 font-[family-name:var(--font-body)] text-[0.55em] font-bold">%</span></b>
      </div>
      <p className="mt-2 text-center text-[0.8125rem] opacity-70">{formatINR(collected)} of {formatINR(target)}</p>
    </div>
  )
}

const METHOD_LABEL: Record<string, string> = { UPI: 'UPI', CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', CHEQUE: 'Cheque', OTHER: 'Other' }
const RING_R = [96, 78, 60, 42]
const RING_MIX = [100, 76, 56, 40]

/** How people paid: one ring per method (up to four; the rest join "Other"), each filled to its share in a shade of
 *  the accent, with a legend of pill swatches. Pointing at a legend row or a ring focuses it: the others fade and
 *  the middle shows its share. The rings draw in once. */
export function MethodRings({ payments }: { payments: { amount: number | string; payment_method: string | null; status: string }[] }) {
  const parts = useMemo(() => {
    const by = new Map<string, number>()
    for (const p of payments) if (p.status === 'SUCCESS') by.set(p.payment_method ?? 'OTHER', (by.get(p.payment_method ?? 'OTHER') ?? 0) + Number(p.amount))
    const all = [...by.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, label: METHOD_LABEL[k] ?? k, value: v }))
    if (all.length <= 4) return all
    const rest = all.slice(3).reduce((s, p) => s + p.value, 0)
    return [...all.slice(0, 3), { key: 'REST', label: 'Other', value: rest }]
  }, [payments])
  const [focus, setFocus] = useState(-1)
  const total = parts.reduce((s, p) => s + p.value, 0)
  if (total === 0) return <p className="py-8 text-center text-sm opacity-70">No payments in this period</p>
  const k = focus < 0 ? 0 : focus
  const pct = (v: number) => Math.round((v / total) * 100)
  const colour = (i: number) => `color-mix(in oklab, var(--accent) ${RING_MIX[i]}%, transparent)`
  return (
    <div className="grid items-center gap-4">
      <div className="relative mx-auto aspect-square w-48">
        <svg viewBox="0 0 220 220" className="size-full" role="img" aria-label={`Payments by method: ${parts.map((p) => `${p.label} ${pct(p.value)}%`).join(', ')}`}>
          {parts.map((p, i) => (
            <g key={p.key} transform="rotate(-90 110 110)" onPointerEnter={() => setFocus(i)} onPointerLeave={() => setFocus(-1)}>
              <circle cx="110" cy="110" r={RING_R[i]} fill="none" stroke={ink(10)} strokeWidth={12} />
              <circle
                cx="110" cy="110" r={RING_R[i]} fill="none"
                stroke={colour(i)}
                strokeWidth={focus === i ? 16 : 12}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${Math.max(0.5, (p.value / total) * 100)} 100`}
                className="ring-draw"
                style={{ opacity: focus < 0 || focus === i ? 1 : 0.22, transition: 'opacity 250ms, stroke-width 250ms', animationDelay: `${i * 130}ms` }}
              />
            </g>
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <b className="dot-num text-3xl leading-none text-accent">{pct(parts[k].value)}<span className="ml-1 font-[family-name:var(--font-body)] text-[0.55em] font-bold">%</span></b>
          <small className="mt-1 text-[0.75rem] opacity-70">{parts[k].label}</small>
        </div>
      </div>
      <ul className="grid">
        {parts.map((p, i) => (
          <li key={p.key} className={i ? 'border-t border-[color-mix(in_oklab,currentColor_12%,transparent)]' : ''}>
            <button
              type="button"
              aria-pressed={focus === i}
              onPointerEnter={() => setFocus(i)}
              onPointerLeave={() => setFocus(-1)}
              onFocus={() => setFocus(i)}
              onBlur={() => setFocus(-1)}
              onClick={() => setFocus((f) => (f === i ? -1 : i))}
              className={`flex min-h-10 w-full items-center gap-3 bg-transparent! px-0 text-left text-[0.875rem] transition-opacity duration-[var(--dur-fast)] ${focus >= 0 && focus !== i ? 'opacity-40' : ''}`}
            >
              <i className="h-2.5 w-6 shrink-0 rounded-full" style={{ background: colour(i) }} />
              <span className="flex-1 opacity-80">{p.label}</span>
              <b className="font-semibold tabular-nums">{formatINR(p.value)}</b>
              <span className="w-10 text-right tabular-nums opacity-60">{pct(p.value)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const PARTS = [
  { label: 'Before 10 am', short: '<10a' },
  { label: '10 am – 2 pm', short: '10–2' },
  { label: '2 pm – 6 pm', short: '2–6' },
  { label: 'After 6 pm', short: '6p+' },
]
const istHourDay = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 5.5 * 3600_000)
  return { hour: d.getUTCHours(), dow: (d.getUTCDay() + 6) % 7 }
}

/** When people pay at the desk, by weekday and time of day, as round dots in the tile's ink: fuller dots took more
 *  money, empty slots are a faint dot. Pointing at a dot names it under the grid and sends a ripple out from it. */
export function PayDots({ payments }: { payments: { amount: number | string; status: string; paid_at: string | null; created_at: string }[] }) {
  const grid = useMemo(() => {
    const g = PARTS.map(() => DAYS.map(() => 0))
    for (const p of payments) {
      if (p.status !== 'SUCCESS') continue
      const { hour, dow } = istHourDay(p.paid_at ?? p.created_at)
      const part = hour < 10 ? 0 : hour < 14 ? 1 : hour < 18 ? 2 : 3
      g[part][dow] += Number(p.amount)
    }
    return g
  }, [payments])
  const [hot, setHot] = useState<{ r: number; c: number } | null>(null)
  const [ripple, setRipple] = useState<{ r: number; c: number; n: number } | null>(null)
  const lastRipple = useRef(0)
  const max = Math.max(...grid.flat())
  if (max === 0) return <p className="py-8 text-center text-sm opacity-70">No payments in this period</p>
  const level = (v: number) => (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4)))
  const busiest = grid.flatMap((row, r) => row.map((v, c) => ({ v, r, c }))).sort((a, b) => b.v - a.v)[0]
  const focus = hot ?? busiest
  const point = (r: number, c: number) => {
    setHot({ r, c })
    const now = performance.now()
    if (now - lastRipple.current < 260) return
    lastRipple.current = now
    setRipple((p) => ({ r, c, n: (p?.n ?? 0) + 1 }))
  }
  return (
    <div className="flex flex-1 flex-col">
      <div className="grid flex-1 grid-cols-[3rem_repeat(7,minmax(0,1fr))] grid-rows-[auto_repeat(4,minmax(2.25rem,1fr))] items-center gap-2 lg:grid-cols-[6rem_repeat(7,minmax(0,1fr))]" onPointerLeave={() => setHot(null)}>
        <span />
        {DAYS.map((d) => <span key={d} className="text-center text-[0.75rem] opacity-60">{d}</span>)}
        {grid.map((row, r) => (
          <div key={r} className="contents">
            <span className="whitespace-nowrap text-[0.75rem] opacity-60"><span className="lg:hidden">{PARTS[r].short}</span><span className="max-lg:hidden">{PARTS[r].label}</span></span>
            {row.map((v, c) => {
              const on = focus.r === r && focus.c === c
              const dist = ripple ? Math.hypot(ripple.r - r, ripple.c - c) : 0
              return (
                <button
                  key={c}
                  type="button"
                  aria-label={`${DAYS[c]}, ${PARTS[r].label}: ${formatINR(v)}`}
                  onPointerEnter={() => point(r, c)}
                  onFocus={() => setHot({ r, c })}
                  onBlur={() => setHot(null)}
                  className="grid h-full min-h-9 place-items-center bg-transparent! p-0 filter-none!"
                >
                  <span
                    key={ripple?.n ?? 0}
                    aria-hidden="true"
                    className={`dot-ripple aspect-square h-[76%] max-h-12 rounded-full transition-[box-shadow] duration-[var(--dur-fast)] ${on ? 'shadow-[0_0_0_2px_var(--ring-gap),0_0_0_4px_currentColor]' : ''}`}
                    style={{ backgroundColor: ink(level(v) === 0 ? 12 : [0, 35, 55, 78, 100][level(v)]), animationDelay: `${dist * 45}ms`, animationPlayState: ripple ? 'running' : 'paused' } as CSSProperties}
                  />
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[0.875rem]" aria-live="polite">
        <span className="font-semibold">{DAYS[focus.c]}, {PARTS[focus.r].label.toLowerCase()}</span>
        <span className="opacity-70"> · {formatINR(grid[focus.r][focus.c])}{hot ? '' : ', the busiest'}</span>
      </p>
    </div>
  )
}
