import { useState } from 'react'
import { ChartBar } from '@phosphor-icons/react'
import { Block, PillBars } from '@/components/kit'
import { ConfirmSheet } from '@/components/shared/ConfirmSheet'
import { Dropdown } from '@/components/shared/Dropdown'
import { formatINR } from '@/lib/format'
import { toast } from '@/lib/toast'
import { useFinanceMonthly, useSetFinanceTarget } from '../finance-api'
import { btn } from '@/components/shared/styles'

type Month = NonNullable<ReturnType<typeof useFinanceMonthly>['data']>[number]

const monthShort = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })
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

export function TargetForm({ month, current, onSaved }: { month: string; current: number | null; onSaved: () => void }) {
  const save = useSetFinanceTarget()
  const [value, setValue] = useState(current === null ? '' : String(current))
  const [removing, setRemoving] = useState(false)
  const n = Number(value)
  const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0
  const failed = () => toast({ tone: 'bad', title: 'Couldn’t save the goal', body: 'Try again.' })
  return (
    <>
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate({ month, amount: n }, { onSuccess: onSaved, onError: failed })
      }}
    >
      <label htmlFor="target" className="text-base font-bold">Monthly goal from {monthLong(month)}</label>
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₹</span>
          <input id="target" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. 200000" className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-background pl-6 pr-3 text-base tabular-nums text-foreground placeholder:text-[var(--text-faint)]" />
        </div>
        {/* Save shows only once there is something new to save; no dimmed button sitting there. */}
        {valid && n !== current && (
          <button type="submit" aria-busy={save.isPending} disabled={save.isPending} className={btn('primary', 'lg', 'shrink-0')}>
            {save.isPending ? 'Saving…' : 'Save goal'}
          </button>
        )}
        {current !== null && n === current && (
          <button type="button" disabled={save.isPending} onClick={() => setRemoving(true)} className={btn('secondary', 'lg', 'shrink-0')}>
            Remove
          </button>
        )}
      </div>
    </form>
    <ConfirmSheet open={removing} title="Remove the goal?" body={`The monthly goal from ${monthLong(month)} is cleared.`} confirmLabel="Remove" danger pending={save.isPending}
      onConfirm={() => save.mutate({ month, amount: null }, { onSuccess: () => { setRemoving(false); setValue(''); onSaved() }, onError: () => { setRemoving(false); failed() } })} onClose={() => setRemoving(false)} />
    </>
  )
}

const METRICS = [
  { value: 'collected', label: 'Collected' },
  { value: 'net', label: 'Net' },
  { value: 'expenses', label: 'Expenses' },
] as const
type Metric = (typeof METRICS)[number]['value']

/** Money by month as chunky bars, one measure at a time, from the first month with any money. Every month with all
 *  three figures opens under the chart. `tile` is the bars alone in a blue card, as tall as two small ones. */
export function ProfitChart({ months = 12, tile = false }: { months?: number; tile?: boolean }) {
  const query = useFinanceMonthly(months)
  const [metric, setMetric] = useState<Metric>('collected')
  const card = 'kit-chart kit-tone-ink kit-card min-w-0 rounded-[var(--radius-lg)] p-4'

  if (query.isPending) return <div aria-busy="true" aria-label="Loading chart" className="skeleton h-72 rounded-[var(--radius-lg)]" />
  if (query.isLoadingError) {
    return (
      <p role="alert" className={`${card} text-base`}>
        Couldn’t load the chart. <button onClick={() => query.refetch()} className="min-h-11 underline">Try again</button>
      </p>
    )
  }

  // The chart starts at the first month with money in or out, so a new gym does not show a row of empty months.
  const first = query.data.findIndex((r) => r.collected > 0 || r.expenses > 0)
  const rows = first < 0 ? [] : query.data.slice(first)
  const bars = (
    <PillBars size="lg" caption={`${METRICS.find((m) => m.value === metric)!.label} by month`} format={formatINR}
      data={rows.map((r) => ({ label: monthShort(r.month), value: r[metric] }))} />
  )
  const picker = <Dropdown label="Show" value={metric} onChange={setMetric} options={[...METRICS]} align="right" />
  if (tile) return <Block tone="blue" size="tall" icon={ChartBar} label="By month" picker={picker} note={rows.length ? undefined : 'No payments yet'} visual={rows.length > 0 && bars} />
  return (
    <section aria-label="Month by month" className={card}>
      <div className="flex min-h-12 items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold">By month</h2>
        {picker}
      </div>
      {rows.length === 0 ? (
        <p className="kit-note py-4 text-base">No payments yet</p>
      ) : (
        <>
          {bars}
          <details className="mt-2 text-base">
            <summary className="flex min-h-12 cursor-pointer items-center font-bold">Every month</summary>
            <ul>
              {[...rows].reverse().map((r) => (
                <li key={r.month} className="border-t border-border py-3 lg:flex lg:justify-between lg:gap-4">
                  <p className="font-bold">{monthLong(r.month)}</p>
                  <p className="kit-note flex flex-wrap gap-x-4 tabular-nums">
                    <span>Collected {formatINR(r.collected)}</span>
                    <span>Expenses {formatINR(r.expenses)}</span>
                    <span>Net {formatINR(r.net)}</span>
                  </p>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
    </section>
  )
}
