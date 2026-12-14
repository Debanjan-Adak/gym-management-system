import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { chartGrid, chartTick, chartTooltip } from '@/components/shared/chartStyle'
import { useUtilization } from './api'

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
const hourNow = () => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()))

/** Average members inside at each hour of the day, one bar per hour. The busiest hour is the orange bar, the current
 *  hour a lighter bar. No extra text around the chart. */
export function UtilizationChart({ days = 30 }: { days?: number }) {
  const { data, isPending, isError } = useUtilization(days)

  if (isPending) return <div aria-busy="true" aria-label="Loading chart" className="skeleton h-64 rounded-[var(--radius-lg)] lg:h-80" />
  if (isError) return <p role="alert" className="text-sm text-muted-foreground">Couldn't load the chart.</p>

  const active = data.filter((d) => d.avg_people > 0)
  if (active.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">No visits recorded in the last {days} days</p>
  }
  // From one hour before the first visit to one hour after the last, never narrower than 6AM to 6PM.
  const from = Math.max(0, Math.min(6, active[0].hour - 1))
  const to = Math.min(23, Math.max(18, active[active.length - 1].hour + 1))
  const rows = data
    .filter((d) => d.hour >= from && d.hour <= to)
    .map((d) => ({ hour: d.hour, people: Number(d.avg_people), peak: d.peak_people }))
  const top = rows.reduce((a, r) => (r.people > a.people ? r : a), rows[0])
  const now = hourNow()
  const fill = (h: number) => (h === top.hour ? 'var(--accent)' : h === now ? 'var(--text-muted)' : 'color-mix(in oklab, var(--text) 32%, transparent)')

  return (
      <div className="h-64 lg:h-80" role="img" aria-label={`Average people in the gym by hour over the last ${days} days. Busiest around ${hourLabel(top.hour)}, about ${Math.round(top.people)} people.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid {...chartGrid} />
            <XAxis
              dataKey="hour"
              ticks={rows.filter((r) => r.hour % 3 === 0).map((r) => r.hour)}
              tickFormatter={hourLabel}
              tick={chartTick}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <YAxis allowDecimals={false} tick={chartTick} axisLine={false} tickLine={false} width={30} tickCount={4} domain={[0, 'auto']} />
            <Tooltip
              {...chartTooltip}
              cursor={false}
              labelFormatter={(h) => hourLabel(Number(h))}
              formatter={(v, _n, item) => [`about ${Math.round(Number(v))} on average, ${(item.payload as { peak: number }).peak} on the busiest day`, 'People']}
            />
            {/* Track bars: every hour sits on a faint full-height pill, the bar rises from zero inside it. */}
            <Bar dataKey="people" radius={999} isAnimationActive={false} background={{ fill: 'color-mix(in oklab, var(--text) 7%, transparent)', radius: 999 }}>
              {rows.map((r) => <Cell key={r.hour} fill={fill(r.hour)} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
  )
}
