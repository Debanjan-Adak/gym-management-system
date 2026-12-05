import { useState } from 'react'
import { RevenueLens } from './MoneyCharts'
import { formatINR } from '@/lib/format'
import { toast } from '@/lib/toast'
import { todayIst } from '../ist'
import { useFinanceMonthly, useSetFinanceTarget } from '../finance-api'

type Month = NonNullable<ReturnType<typeof useFinanceMonthly>['data']>[number]

const monthLong = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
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
  const hasData = rows.some((r) => r.collected > 0 || r.expenses > 0)
  const trendText = !s.trend
    ? '–'
    : s.trend.pct === null
      ? `${s.trend.perMonth >= 0 ? '+' : '−'}${formatINR(Math.abs(Math.round(s.trend.perMonth)))}`
      : `${s.trend.pct >= 0 ? '+' : '−'}${Math.abs(s.trend.pct).toFixed(0)}%`

  return (
    <div>
      {/* The Corbel revenue chart: striped bars, a lens on the month in focus with its numbers above it, the average. */}
      <RevenueLens rows={rows} />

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
