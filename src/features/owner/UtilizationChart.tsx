import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useUtilization } from './api'

const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? 'AM' : 'PM'}`

/** Average members inside at each hour of the day. Draws the capacity as a dashed line when it is set. */
export function UtilizationChart({ capacity, days = 30 }: { capacity: number | null; days?: number }) {
  const { data, isPending, isError } = useUtilization(days)

  if (isPending) return <div aria-busy="true" aria-label="Loading chart" className="skeleton h-56 rounded-[var(--radius-lg)] lg:h-72" />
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
  const tick = { fill: 'currentColor', fontSize: 13, fontWeight: 600 }

  return (
    <div className="h-56 text-neutral-100 lg:h-72" role="img" aria-label={`Average people in the gym by hour of day over the last ${days} days`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
          <CartesianGrid vertical={false} stroke="#4a4a4a" strokeDasharray="3 5" />
          <XAxis
            dataKey="hour"
            ticks={rows.filter((r) => r.hour % 3 === 0).map((r) => r.hour)}
            tickFormatter={hourLabel}
            tick={tick}
            axisLine={false}
            tickLine={false}
          />
          <YAxis allowDecimals={false} tick={tick} axisLine={false} tickLine={false} domain={[0, (max: number) => Math.max(Math.ceil(max), capacity ?? 0)]} />
          {capacity ? (
            <ReferenceLine y={capacity} stroke="currentColor" strokeDasharray="6 6" label={{ value: 'Capacity', position: 'insideTopRight', fill: 'currentColor', fontSize: 12, fontWeight: 600 }} />
          ) : null}
          <Tooltip
            cursor={{ stroke: 'var(--muted-foreground)' }}
            contentStyle={{ background: '#000', border: '1px solid var(--border)', borderRadius: 12, color: '#fff' }}
            labelFormatter={(h) => hourLabel(Number(h))}
            formatter={(v, _n, item) => [`${Number(v).toFixed(1)} on average, busiest day ${(item.payload as { peak: number }).peak}`, 'People']}
          />
          <Area type="monotone" dataKey="people" stroke="var(--accent)" strokeWidth={3} fill="var(--accent)" fillOpacity={0.12} dot={false} activeDot={{ r: 5, fill: 'var(--accent)' }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
