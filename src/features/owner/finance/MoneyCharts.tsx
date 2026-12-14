import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { formatINR } from '@/lib/format'

// Money charts for the Payments page, adapted from the Corbel dashboard's revenue chart, donut and gauge: same ideas
// (a lens that glides to the month you point at, a donut whose legend focuses a slice, a gauge with lit ticks), drawn
// with the app's own tokens and dot font. No counting numbers; transitions are CSS and stop under reduced motion.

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
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)'

/** Money collected by month as soft striped bars; the month you point at (or tap, or reach with the arrow keys) is a
 *  solid bar with its numbers in a card above it. A dashed line marks the average month. All movement is transform
 *  (the lens and card slide, the fill rises), so nothing re-lays out while it moves. */
export function RevenueLens({ rows }: { rows: Month[] }) {
  const first = rows.findIndex((r) => r.collected > 0 || r.expenses > 0)
  const data = first < 0 ? [] : rows.slice(first)
  const last = data.length - 1
  const [pinned, setPinned] = useState(last)
  const [shown, setShown] = useState(last)
  const cols = useRef<HTMLDivElement>(null)
  const btns = useRef<(HTMLButtonElement | null)[]>([])
  if (data.length === 0) return <p className="py-10 text-center text-sm text-muted-foreground">No money in or out yet</p>

  const max = niceMax(Math.max(...data.map((d) => d.collected)))
  const done = data.slice(0, -1).filter((d) => d.collected > 0)
  const avg = done.length ? done.reduce((s, d) => s + d.collected, 0) / done.length : null
  const at = Math.min(shown, last)
  const cur = data[at]
  const prev = at > 0 ? data[at - 1] : null
  const change = prev && prev.collected > 0 ? Math.round(((cur.collected - prev.collected) / prev.collected) * 100) : null
  const empty = (v: number) => `${100 - Math.min(100, (v / max) * 100)}%` // how far down the fill starts
  const nearest = (x: number) => {
    const box = cols.current?.getBoundingClientRect()
    if (!box?.width) return at
    return Math.max(0, Math.min(last, Math.floor(((x - box.left) / box.width) * data.length)))
  }
  const onKey = (i: number) => (e: KeyboardEvent) => {
    const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1
    if (n < 0 || n > last) return
    e.preventDefault()
    setPinned(n); setShown(n)
    btns.current[n]?.focus()
  }
  const w = `calc(100% / ${data.length})`
  const slide = { transform: `translateX(${at * 100}%)`, transition: `transform 550ms ${EASE}` }
  const rise = (v: number) => ({ transform: `translateY(${empty(v)})`, transition: `transform 600ms ${EASE}` })

  return (
    <div>
      <div className="relative pb-7 pt-28">
        <div className="relative h-56 lg:h-64">
          {/* Five dashed guide lines with their amounts. */}
          <div aria-hidden="true" className="absolute inset-0 flex flex-col justify-between">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="relative h-0 pl-12">
                <i className="block border-t border-dashed border-[var(--chart-grid)]" />
                <span className="absolute -top-2 left-0 w-10 text-right text-[0.75rem] tabular-nums text-[var(--text-muted)]">{compact(max * (1 - i / 4))}</span>
              </div>
            ))}
          </div>
          {avg !== null && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-12 right-0 z-[2]" style={rise(avg)}>
              <div className="border-t-[1.5px] border-dashed border-[var(--text-muted)]">
                <span className="absolute -top-6 right-0 rounded-md bg-secondary px-2 py-0.5 text-[0.75rem] font-semibold">avg {compact(avg)}</span>
              </div>
            </div>
          )}
          <div
            ref={cols}
            role="group"
            aria-label="Money collected by month. Use the arrow keys to read each month."
            className="absolute inset-y-0 left-12 right-0 flex"
            onPointerMove={(e) => { if (e.pointerType === 'mouse') setShown(nearest(e.clientX)) }}
            onPointerLeave={(e) => { if (e.pointerType === 'mouse') setShown(pinned) }}
            onClick={(e) => { const i = nearest(e.clientX); setPinned(i); setShown(i) }}
          >
            {/* The lens: one solid bar that glides to the month in focus. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-[1] flex justify-center" style={{ width: w, ...slide }}>
              <span className="relative h-full w-[min(32px,66%)] overflow-hidden rounded-full">
                <span className="absolute inset-0 rounded-full bg-[var(--chart-collected)]" style={rise(cur.collected)}>
                  <span className="absolute left-1/2 top-1.5 -ml-1 size-2 rounded-full bg-white" />
                </span>
              </span>
            </div>
            {data.map((d, i) => (
              <button
                key={d.month}
                ref={(el) => { btns.current[i] = el }}
                type="button"
                tabIndex={i === pinned ? 0 : -1}
                aria-label={`${monthLong(d.month)}: ${formatINR(d.collected)} collected`}
                onFocus={() => setShown(i)}
                onBlur={() => setShown(pinned)}
                onKeyDown={onKey(i)}
                className="relative flex h-full min-h-0 flex-1 justify-center rounded-[10px] bg-transparent! filter-none! focus-visible:outline-offset-[-2px]"
              >
                <span className="relative h-full w-[min(32px,66%)] overflow-hidden rounded-full">
                  <span className="money-hatch absolute inset-0 rounded-full" style={{ transform: `translateY(${empty(d.collected)})` }} />
                </span>
                <span className={`absolute -bottom-6 text-[0.75rem] ${i === at ? 'font-bold text-foreground' : 'text-[var(--text-muted)]'}`}>{monthShort(d.month)}</span>
              </button>
            ))}
            {/* The card rides with the lens: a full-height column slides across, and inside it the card rises to sit
                just above the bar's top. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-[3]" style={{ width: w, ...slide }}>
              <div className="absolute inset-0" style={rise(cur.collected)}>
                <div
                  className="absolute bottom-[calc(100%+12px)] left-1/2 w-44 rounded-[var(--radius-md)] bg-foreground p-3 text-[0.8125rem] text-background shadow-[0_12px_32px_rgb(0_0_0/0.35)]"
                  style={{ transform: `translateX(-${10 + (data.length > 1 ? (at / last) * 80 : 40)}%)`, transition: `transform 550ms ${EASE}` }}
                >
                  <p className="mb-1.5 font-bold">{monthLong(cur.month)}</p>
                  <dl className="grid gap-0.5">
                    <div className="flex justify-between gap-3"><dt className="opacity-70">Collected</dt><dd className="font-semibold tabular-nums">{formatINR(cur.collected)}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="opacity-70">Expenses</dt><dd className="font-semibold tabular-nums">{formatINR(cur.expenses)}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="opacity-70">Net</dt><dd className="font-semibold tabular-nums">{formatINR(cur.net)}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="opacity-70">vs month before</dt><dd className="font-semibold tabular-nums">{change === null ? '–' : `${change >= 0 ? '+' : '−'}${Math.abs(change)}%`}</dd></div>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{monthLong(cur.month)}: {formatINR(cur.collected)} collected, {formatINR(cur.net)} net.</p>
    </div>
  )
}

const METHOD_LABEL: Record<string, string> = { UPI: 'UPI', CASH: 'Cash', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', CHEQUE: 'Cheque', OTHER: 'Other' }
const SLICE = ['var(--chart-collected)', 'var(--chart-net)', 'var(--chart-expenses)', 'var(--text-muted)', 'var(--chart-grid)']

/** How people paid in the chosen period: a donut and a legend. Pointing at a slice or a legend row focuses it and
 *  shows its share in the middle; with nothing in focus the middle shows the biggest. */
export function MethodDonut({ payments }: { payments: { amount: number | string; payment_method: string | null; status: string }[] }) {
  const parts = useMemo(() => {
    const by = new Map<string, number>()
    for (const p of payments) if (p.status === 'SUCCESS') by.set(p.payment_method ?? 'OTHER', (by.get(p.payment_method ?? 'OTHER') ?? 0) + Number(p.amount))
    return [...by.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, label: METHOD_LABEL[k] ?? k, value: v }))
  }, [payments])
  const [focus, setFocus] = useState(-1)
  const total = parts.reduce((s, p) => s + p.value, 0)
  if (total === 0) return <p className="py-8 text-center text-sm text-muted-foreground">No payments in this period</p>
  const C = 2 * Math.PI * 62
  const GAP = parts.length > 1 ? 3 : 0
  let acc = 0
  const k = focus < 0 ? 0 : focus
  return (
    <div className="grid items-center gap-5 sm:grid-cols-[minmax(0,1fr)_10rem]">
      <ul className="grid gap-0.5">
        {parts.map((p, i) => (
          <li key={p.key}>
            <button
              type="button"
              aria-pressed={focus === i}
              onPointerEnter={() => setFocus(i)}
              onPointerLeave={() => setFocus(-1)}
              onFocus={() => setFocus(i)}
              onBlur={() => setFocus(-1)}
              onClick={() => setFocus((f) => (f === i ? -1 : i))}
              className={`flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left text-[0.875rem] transition-opacity duration-200 ${focus >= 0 && focus !== i ? 'opacity-40' : ''}`}
            >
              <i className="size-2.5 shrink-0 rounded-[3px]" style={{ background: SLICE[i % SLICE.length] }} />
              <span className="flex-1 text-muted-foreground">{p.label}</span>
              <b className="font-semibold tabular-nums">{formatINR(p.value)}</b>
            </button>
          </li>
        ))}
      </ul>
      <div className="relative mx-auto aspect-square w-40 sm:row-start-1 sm:col-start-2">
        <svg viewBox="0 0 160 160" className="size-full -rotate-90" role="img" aria-label={`Payments by method: ${parts.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(', ')}`}>
          <circle cx="80" cy="80" r="62" fill="none" stroke="var(--surface-2)" strokeWidth={20} />
          {parts.map((p, i) => {
            const len = (p.value / total) * C
            const el = (
              <circle
                key={p.key}
                cx="80" cy="80" r="62" fill="none" strokeWidth={20}
                stroke={SLICE[i % SLICE.length]}
                strokeDasharray={`${Math.max(0, len - GAP)} ${C}`}
                strokeDashoffset={-acc}
                onPointerEnter={() => setFocus(i)}
                onPointerLeave={() => setFocus(-1)}
                style={{ opacity: focus < 0 || focus === i ? 1 : 0.3, transition: 'opacity 250ms' }}
              />
            )
            acc += len
            return el
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <b className="font-display text-3xl font-black tabular-nums">{Math.round((parts[k].value / total) * 100)}%</b>
          <small className="mt-1 text-[0.8125rem] text-muted-foreground">{parts[k].label}</small>
        </div>
      </div>
    </div>
  )
}

const TICKS = 31
const ARC = 'M30 125 A90 90 0 0 1 210 125'
const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const a = Math.PI - (i / (TICKS - 1)) * Math.PI
  const r2 = i % 5 === 0 ? 113 : 109
  return { x1: 120 + 104 * Math.cos(a), y1: 125 - 104 * Math.sin(a), x2: 120 + r2 * Math.cos(a), y2: 125 - r2 * Math.sin(a) }
})

/** This month's collections against the target: an arc that fills, ticks that light up to it, a knob at the end. */
export function TargetGauge({ collected, target }: { collected: number; target: number }) {
  const share = Math.max(0, Math.min(1, collected / target))
  const a = Math.PI - share * Math.PI
  const lit = Math.round(share * (TICKS - 1))
  return (
    <div className="relative mx-auto w-full max-w-72">
      <svg viewBox="0 0 240 136" className="block h-auto w-full overflow-visible" role="img" aria-label={`${Math.round(share * 100)}% of this month's target`}>
        {TICK_LINES.map((t, i) => (
          <line key={i} {...t} stroke="var(--text)" strokeWidth={2} strokeLinecap="round" style={{ opacity: i <= lit ? 1 : 0.24, transition: 'opacity 300ms' }} />
        ))}
        <path d={ARC} fill="none" stroke="var(--surface-2)" strokeWidth={16} strokeLinecap="round" />
        <path d={ARC} fill="none" stroke="var(--accent)" strokeWidth={16} strokeLinecap="round" pathLength={1} strokeDasharray={`${share} 1`} style={{ transition: `stroke-dasharray 900ms ${EASE}` }} />
        <circle r={10} cx={120 + 90 * Math.cos(a)} cy={125 - 90 * Math.sin(a)} fill="var(--surface)" stroke="var(--accent)" strokeWidth={3} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 grid justify-items-center">
        <b className="font-display text-4xl font-black tabular-nums">{Math.round(share * 100)}%</b>
        <small className="mt-1 text-[0.8125rem] text-muted-foreground">{formatINR(collected)} of {formatINR(target)}</small>
      </div>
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

/** When people pay at the desk, by weekday and time of day: darker cells took more money. Pointing at a cell names it
 *  and its total under the grid; the busiest cell is named when nothing is in focus. */
export function PayHeatmap({ payments }: { payments: { amount: number | string; status: string; paid_at: string | null; created_at: string }[] }) {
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
  const max = Math.max(...grid.flat())
  if (max === 0) return <p className="py-8 text-center text-sm text-muted-foreground">No payments in this period</p>
  const level = (v: number) => (v <= 0 ? 0 : Math.max(1, Math.ceil((v / max) * 4)))
  const busiest = grid.flatMap((row, r) => row.map((v, c) => ({ v, r, c }))).sort((a, b) => b.v - a.v)[0]
  const focus = hot ?? busiest
  return (
    <div>
      <div className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] items-center gap-1.5 lg:grid-cols-[6rem_repeat(7,minmax(0,1fr))]" onPointerLeave={() => setHot(null)}>
        <span />
        {DAYS.map((d) => <span key={d} className="text-center text-[0.75rem] text-[var(--text-muted)]">{d}</span>)}
        {grid.map((row, r) => (
          <div key={r} className="contents">
            <span className="whitespace-nowrap text-[0.75rem] text-[var(--text-muted)]"><span className="lg:hidden">{PARTS[r].short}</span><span className="max-lg:hidden">{PARTS[r].label}</span></span>
            {row.map((v, c) => (
              <button
                key={c}
                type="button"
                aria-label={`${DAYS[c]}, ${PARTS[r].label}: ${formatINR(v)}`}
                onPointerEnter={() => setHot({ r, c })}
                onFocus={() => setHot({ r, c })}
                onBlur={() => setHot(null)}
                className="grid h-8 min-h-0 place-items-center rounded-[10px] bg-transparent! filter-none! lg:h-9"
              >
                {/* Dot matrix: a round dot per cell, empty cells as a faint track, fuller cells mixed further into the
                    collected colour (design/test/DESIGN.md). */}
                {/* The cell in focus gets a round ring in the text colour around its dot. */}
                <span aria-hidden="true" className={`grid aspect-square h-[92%] place-items-center rounded-full ${focus.r === r && focus.c === c ? 'bg-[var(--text)]' : ''}`}>
                <span
                  aria-hidden="true"
                  className="aspect-square h-[78%] transition-[background-color] duration-200 rounded-full"
                  style={{ backgroundColor: level(v) === 0 ? 'color-mix(in oklab, var(--text) 10%, transparent)' : `color-mix(in oklab, var(--chart-collected) ${[0, 35, 55, 78, 100][level(v)]}%, transparent)` }}
                />
                </span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[0.875rem]" aria-live="polite">
        <span className="font-semibold">{DAYS[focus.c]}, {PARTS[focus.r].label.toLowerCase()}</span>
        <span className="text-muted-foreground"> · {formatINR(grid[focus.r][focus.c])}{hot ? '' : ', the busiest'}</span>
      </p>
    </div>
  )
}
