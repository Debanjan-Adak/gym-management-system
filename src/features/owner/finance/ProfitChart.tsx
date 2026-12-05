import { useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { chartGrid, chartTick, chartTooltip } from '@/components/shared/chartStyle'
import { formatINR } from '@/lib/format'
import { toast } from '@/lib/toast'
import { todayIst } from '../ist'
import { useFinanceMonthly, useSetFinanceTarget } from '../finance-api'

type Month = NonNullable<ReturnType<typeof useFinanceMonthly>['data']>[number]

const monthShort = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })
const monthLong = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
// Axis labels: one decimal below 10k and below 10L, so 1,500 reads ₹1.5k (not a rounded-up ₹2k); trailing .0 dropped.
const trim = (n: number) => n.toFixed(1).replace(/\.0$/, '')
const compact = (v: number) => {
  const a = Math.abs(v)
  if (a >= 100_000) return `₹${a >= 1_000_000 ? Math.round(v / 100_000) : trim(v / 100_000)}L`
  if (a >= 1000) return `₹${a >= 10_000 ? Math.round(v / 1000) : trim(v / 1000)}k`
  return `₹${Math.round(v)}`
}
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length

/** Least-squares slope of the values against their index: rupees per month. */
function slope(xs: number[]) {
  const n = xs.length
  const mx = (n - 1) / 2
  const my = mean(xs)
  let num = 0
  let den = 0
  xs.forEach((y, i) => {
    num += (i - mx) * (y - my)
    den += (i - mx) ** 2
  })
  return den === 0 ? 0 : num / den
}

/** Averages and trend use full months only, from the first month with any money in or out. */
function stats(rows: Month[], thisMonth: string) {
  const firstActive = rows.findIndex((r) => r.collected > 0 || r.expenses > 0)
  const full = firstActive < 0 ? [] : rows.slice(firstActive).filter((r) => r.month < thisMonth)
  const current = rows.find((r) => r.month === thisMonth)
  const collected = full.map((r) => r.collected)
  let trend: { pct: number | null; perMonth: number } | null = null
  if (full.length >= 6) {
    const last = mean(collected.slice(-3))
    const prev = mean(collected.slice(-6, -3))
    trend = { pct: prev === 0 ? null : ((last - prev) / prev) * 100, perMonth: slope(collected) }
  } else if (full.length >= 2) {
    trend = { pct: null, perMonth: slope(collected) }
  }
  return {
    months: full.length,
    avgCollected: full.length ? mean(collected) : null,
    avgNet: full.length ? mean(full.map((r) => r.net)) : null,
    trend,
    attainment: current?.target ? (current.collected / current.target) * 100 : null,
    current,
  }
}

/** One figure under the chart: label, number, one short line. Fixed sizes, one line each, so boxes never reflow. */
function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 rounded-[var(--radius-md)] bg-secondary p-3">
      <p className="truncate text-[0.8125rem] text-muted-foreground">{label}</p>
      <p className="mt-2 font-dot text-2xl leading-none">{value}</p>
      {note && <p className="mt-2 truncate text-[0.8125rem] text-[var(--text-muted)]">{note}</p>}
    </div>
  )
}

function Key({ color, label, dashed, line }: { color: string; label: string; dashed?: boolean; line?: boolean }) {
  return (
    <li className="flex items-center gap-2">
      {line ? (
        <span aria-hidden="true" className="w-4 border-t-2" style={{ borderColor: color, borderStyle: dashed ? 'dashed' : 'solid' }} />
      ) : (
        <span aria-hidden="true" className="size-3 rounded-[3px]" style={{ background: color }} />
      )}
      {label}
    </li>
  )
}

function TargetForm({ month, current }: { month: string; current: number | null }) {
  const save = useSetFinanceTarget()
  const [value, setValue] = useState(current === null ? '' : String(current))
  const n = Number(value)
  const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0
  const failed = () => toast({ tone: 'info', title: "Couldn't save the target", body: 'Please try again.' })
  return (
    <form
      className="mt-4 flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ month, amount: n }, { onError: failed })
      }}
    >
      <label htmlFor="target" className="text-[0.8125rem] text-muted-foreground">Monthly target, from {monthLong(month)}</label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₹</span>
          <input id="target" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. 200000" className="h-12 w-full rounded-md border border-[var(--border-strong)] bg-background pl-7 pr-3 text-base tabular-nums text-foreground placeholder:text-[var(--text-faint)]" />
        </div>
        {/* Save shows only once there is something new to save; no dimmed button sitting there. */}
        {valid && n !== current && (
          <button type="submit" disabled={save.isPending} className="h-12 shrink-0 rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground">
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
        )}
        {current !== null && n === current && (
          <button type="button" disabled={save.isPending} onClick={() => save.mutate({ month, amount: null }, { onSuccess: () => setValue(''), onError: failed })} className="h-12 shrink-0 rounded-full border px-5 text-sm font-medium">
            Remove
          </button>
        )}
      </div>
    </form>
  )
}

/** Money in and out by month: bars for collected and expenses (and the target line when set), from the first month
 *  with any money. Net and the averages are in the tooltip and the boxes under the chart, not drawn. */
export function ProfitChart({ months = 12 }: { months?: number }) {
  const query = useFinanceMonthly(months)
  const thisMonth = `${todayIst().slice(0, 7)}-01`

  if (query.isPending) return <div aria-busy="true" aria-label="Loading chart" className="skeleton h-60 rounded-[var(--radius-lg)] lg:h-80" />
  if (query.isError) {
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        Couldn't load the chart. <button onClick={() => query.refetch()} className="underline">Try again</button>
      </p>
    )
  }

  const rows = query.data
  const s = stats(rows, thisMonth)
  // The chart starts at the first month with money in or out, so a new gym does not show a row of empty months.
  const first = rows.findIndex((r) => r.collected > 0 || r.expenses > 0)
  const shown = first < 0 ? [] : rows.slice(first)
  const hasData = rows.some((r) => r.collected > 0 || r.expenses > 0)
  const hasTarget = rows.some((r) => r.target !== null)
  const trendText = !s.trend
    ? '–'
    : s.trend.pct === null
      ? `${s.trend.perMonth >= 0 ? '+' : '−'}${formatINR(Math.abs(Math.round(s.trend.perMonth)))}`
      : `${s.trend.pct >= 0 ? '+' : '−'}${Math.abs(s.trend.pct).toFixed(0)}%`

  return (
    <div>
      {hasData ? (
        <>
          <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <Key color="var(--chart-collected)" label="Collected" />
            <Key color="var(--chart-expenses)" label="Expenses" />
            {hasTarget && <Key color="var(--accent)" label="Target" line dashed />}
          </ul>
          <div className="h-60 lg:h-80" role="img" aria-label={`Collected, expenses and net for the last ${months} months`}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={shown} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={3} barCategoryGap="28%">
                <CartesianGrid {...chartGrid} />
                <XAxis dataKey="month" tickFormatter={monthShort} tick={chartTick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={12} />
                <YAxis tickFormatter={compact} tick={chartTick} axisLine={false} tickLine={false} width={44} tickCount={4} />
                <ReferenceLine y={0} stroke="var(--chart-grid)" />
                <Tooltip
                  {...chartTooltip}
                  cursor={{ fill: 'var(--text)', fillOpacity: 0.06 }}
                  labelFormatter={(m) => monthLong(String(m))}
                  formatter={(v, name) => [formatINR(Number(v)), String(name)]}
                />
                {/* Net is in the tooltip and the boxes below; drawn as a line it spiked from zero and crowded the bars. */}
                <Line dataKey="net" name="Net" stroke="none" dot={false} activeDot={false} legendType="none" isAnimationActive={false} />
                <Bar dataKey="collected" name="Collected" fill="var(--chart-collected)" radius={[6, 6, 2, 2]} maxBarSize={36} isAnimationActive={false} />
                <Bar dataKey="expenses" name="Expenses" fill="var(--chart-expenses)" radius={[6, 6, 2, 2]} maxBarSize={36} isAnimationActive={false} />
                {hasTarget && <Line dataKey="target" name="Target" type="stepAfter" stroke="var(--accent)" strokeWidth={2} strokeDasharray="6 4" dot={false} connectNulls={false} isAnimationActive={false} />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      ) : (
        <p className="py-10 text-center text-sm text-muted-foreground">No money in or out in the last {months} months</p>
      )}

      {/* Only the figures that exist yet: no boxes of dashes waiting for more months of data. */}
      {(s.avgCollected !== null || s.trend || s.attainment !== null) && (
        <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {s.avgCollected !== null && <Stat label="Avg collected" value={formatINR(Math.round(s.avgCollected))} note="a month" />}
          {s.avgNet !== null && <Stat label="Avg net" value={formatINR(Math.round(s.avgNet))} note="a month" />}
          {s.trend && <Stat label="Trend" value={trendText} note={`${s.trend.perMonth >= 0 ? '+' : '−'}${formatINR(Math.abs(Math.round(s.trend.perMonth)))} a month`} />}
          {s.attainment !== null && <Stat label="Target" value={`${Math.round(s.attainment)}%`} note={`${formatINR(s.current?.collected ?? 0)} of ${formatINR(s.current?.target ?? 0)}`} />}
        </div>
      )}

      <TargetForm key={String(s.current?.target ?? '')} month={thisMonth} current={s.current?.target ?? null} />

      {hasData && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted-foreground">See as a table</summary>
          <table className="mt-2 w-full text-left">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Month</th>
                <th className="py-1 text-right font-medium">Collected</th>
                <th className="py-1 text-right font-medium">Expenses</th>
                <th className="py-1 text-right font-medium">Net</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {[...rows].reverse().map((r) => (
                <tr key={r.month} className="border-t border-dashed border-border">
                  <td className="py-2 font-sans">{monthLong(r.month)}</td>
                  <td className="py-2 text-right">{formatINR(r.collected)}</td>
                  <td className="py-2 text-right">{formatINR(r.expenses)}</td>
                  <td className="py-2 text-right">{formatINR(r.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  )
}
