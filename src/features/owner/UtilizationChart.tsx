import { Area, AreaChart, CartesianGrid, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { chartGrid, chartTick, chartTooltip } from '@/components/shared/chartStyle'
import { useUtilization } from './api'

const hourLabel = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`
const hourNow = () => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()))

/** Average members inside at each hour of the day. Draws the capacity as a dashed line when it is set. */
export function UtilizationChart({ capacity, days = 30 }: { capacity: number | null; days?: number }) {
  const { data, isPending, isError } = useUtilization(days)

  if (isPending) return <div aria-busy="true" aria-label="Loading chart" className="skeleton h-52 rounded-[var(--radius-lg)] lg:h-72" />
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
  // One direct label: the busiest hour on average. And where today is, so the owner reads "busy soon" at a glance.
  const top = rows.reduce((a, r) => (r.people > a.people ? r : a), rows[0])
  const now = hourNow()

  return (
    <div className="h-52 lg:h-72" role="img" aria-label={`Average people in the gym by hour of day over the last ${days} days`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
          <YAxis allowDecimals={false} tick={chartTick} axisLine={false} tickLine={false} width={28} domain={[0, (max: number) => Math.max(Math.ceil(max), capacity ?? 0)]} />
          {capacity ? (
            <ReferenceLine y={capacity} stroke="var(--chart-guide)" strokeDasharray="6 6" label={{ value: 'Capacity', position: 'insideTopRight', fill: 'var(--text-muted)', fontSize: 11 }} />
          ) : null}
          <Tooltip
            {...chartTooltip}
            labelFormatter={(h) => hourLabel(Number(h))}
            formatter={(v, _n, item) => [`${Number(v).toFixed(1)} on average, busiest day ${(item.payload as { peak: number }).peak}`, 'People']}
          />
          {now >= from && now <= to && (
            <ReferenceLine x={now} stroke="var(--chart-guide)" strokeDasharray="2 4" label={{ value: 'Now', position: 'insideTopLeft', fill: 'var(--text-muted)', fontSize: 11 }} />
          )}
          <Area type="monotone" dataKey="people" stroke="var(--accent)" strokeWidth={2} fill="var(--accent)" fillOpacity={0.12} dot={false} activeDot={{ r: 5, fill: 'var(--accent)', stroke: 'var(--surface)', strokeWidth: 2 }} isAnimationActive={false} />
          <ReferenceDot
            x={top.hour}
            y={top.people}
            r={5}
            fill="var(--accent)"
            stroke="var(--surface)"
            strokeWidth={2}
            label={{ value: `Busiest, ${hourLabel(top.hour)}`, position: 'top', fill: 'var(--text)', fontSize: 11, fontWeight: 600 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
