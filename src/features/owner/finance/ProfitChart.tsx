import { useState } from 'react'
import { ProfitLine } from './BentoCharts'
import { formatINR } from '@/lib/format'
import { toast } from '@/lib/toast'
import { todayIst } from '../ist'
import { useFinanceMonthly, useSetFinanceTarget } from '../finance-api'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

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
export function stats(rows: Month[], thisMonth: string) {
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

/** One figure under the chart: label, number, one short line. */
function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="@container min-w-0 rounded-[var(--radius-md)] bg-secondary p-3">
      <p className="text-base text-muted-foreground">{label}</p>
      {/* Shrinks with its box so a long amount ("₹1,58,867") never runs into the next one. */}
      <p className="mt-2 whitespace-nowrap font-display text-[min(1.5rem,17cqi)] font-black leading-none tabular-nums">{value}</p>
      {note && <p className="mt-2 text-base text-[var(--text-muted)]">{note}</p>}
    </div>
  )
}

export function TargetForm({ month, current, onSaved }: { month: string; current: number | null; onSaved: () => void }) {
  const save = useSetFinanceTarget()
  const [value, setValue] = useState(current === null ? '' : String(current))
  const n = Number(value)
  const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0
  const failed = () => toast({ tone: 'info', title: "Couldn't save the goal", body: 'Please try again.' })
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ month, amount: n }, { onSuccess: onSaved, onError: failed })
      }}
    >
      <label htmlFor="target" className="text-base text-muted-foreground">Goal for money collected each month, from {monthLong(month)}</label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₹</span>
          <input id="target" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. 200000" className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-background pl-6 pr-3 text-base tabular-nums text-foreground placeholder:text-[var(--text-faint)]" />
        </div>
        {/* Save shows only once there is something new to save; no dimmed button sitting there. */}
        {valid && n !== current && (
          <button type="submit" disabled={save.isPending} className={btn('primary', 'lg', 'shrink-0')}>
            {save.isPending ? <><Spinner />Saving…</> : 'Save goal'}
          </button>
        )}
        {current !== null && n === current && (
          <button type="button" disabled={save.isPending} onClick={() => save.mutate({ month, amount: null }, { onSuccess: () => { setValue(''); onSaved() }, onError: failed })} className={btn('secondary', 'lg', 'shrink-0')}>
            Remove
          </button>
        )}
      </div>
    </form>
  )
}

/** Money in and out by month: bars for collected and expenses (and the target line when set), from the first month
 *  with any money. Net and the averages are in the tooltip and the boxes under the chart, not drawn. */
export function ProfitChart({ months = 12, monthRows = true }: { months?: number; /** Phone month rows; off where the page already lists the months. */ monthRows?: boolean }) {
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
  const hasData = first >= 0
  const newestFirst = hasData ? rows.slice(first).reverse() : []
  // Six months show; older ones fold away so the list stays short.
  const monthRow = (r: Month) => (
    <li key={r.month} className="border-t border-dashed border-border py-3">
      <p className="font-semibold">{monthLong(r.month)}</p>
      <p className="mt-1 flex flex-wrap justify-between gap-x-4 tabular-nums">
        <span><span className="text-muted-foreground">Collected </span>{formatINR(r.collected)}</span>
        <span><span className="text-muted-foreground">Net </span>{formatINR(r.net)}</span>
      </p>
    </li>
  )
  const trendText = !s.trend
    ? '–'
    : s.trend.pct === null
      ? `${s.trend.perMonth >= 0 ? '+' : '−'}${formatINR(Math.abs(Math.round(s.trend.perMonth)))}`
      : `${s.trend.pct >= 0 ? '+' : '−'}${Math.abs(s.trend.pct).toFixed(0)}%`

  return (
    <div>
      <ProfitLine rows={rows} />

      {/* Only the figures that exist yet: no boxes of dashes waiting for more months of data. */}
      {(s.avgCollected !== null || s.trend) && (
        <div className="mt-4 flex flex-wrap gap-2 [&>*]:flex-1 [&>*]:basis-32">
          {s.avgCollected !== null && <Stat label="Avg collected" value={formatINR(Math.round(s.avgCollected))} note="a month" />}
          {s.avgNet !== null && <Stat label="Avg net" value={formatINR(Math.round(s.avgNet))} note="a month" />}
          {s.trend && <Stat label="Trend" value={trendText} note={`${s.trend.perMonth >= 0 ? '+' : '−'}${formatINR(Math.abs(Math.round(s.trend.perMonth)))} a month`} />}
        </div>
      )}


      {hasData && monthRows && (
        <div className="mt-4 text-base lg:hidden">
          <ul>{newestFirst.slice(0, 6).map(monthRow)}</ul>
          {newestFirst.length > 6 && (
            <details>
              <summary className="flex min-h-12 cursor-pointer items-center text-muted-foreground">Earlier months</summary>
              <ul>{newestFirst.slice(6).map(monthRow)}</ul>
            </details>
          )}
        </div>
      )}

      {hasData && (
        <details className="mt-4 text-sm max-lg:hidden">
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
