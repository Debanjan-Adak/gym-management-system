import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { chartGrid, chartTick, chartTooltip } from '@/components/shared/chartStyle'
import { shortDay } from './progress-api'

/** One measurement over time: a single 2px line with dots, a crosshair tooltip, and a recessive grid.
 *  One series, so no legend; the card title names it. */
export function MeasurementChart({ points, unit, label }: { points: { date: string; value: number }[]; unit: string; label: string }) {
  const values = points.map((p) => p.value)
  const pad = Math.max(1, (Math.max(...values) - Math.min(...values)) * 0.2)
  return (
    <div className="h-44 lg:h-52" role="img" aria-label={`${label} over time, ${points.length} readings`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
          <CartesianGrid {...chartGrid} />
          <XAxis dataKey="date" tickFormatter={shortDay} tick={chartTick} axisLine={false} tickLine={false} minTickGap={32} interval="preserveStartEnd" />
          <YAxis
            tick={chartTick}
            axisLine={false}
            tickLine={false}
            width={36}
            domain={[Math.floor(Math.min(...values) - pad), Math.ceil(Math.max(...values) + pad)]}
            allowDecimals={false}
          />
          <Tooltip
            {...chartTooltip}
            labelFormatter={(d) => shortDay(String(d))}
            formatter={(v) => [`${v} ${unit}`, label]}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="var(--accent)"
            strokeWidth={2}
            dot={{ r: 4, fill: 'var(--accent)', stroke: 'var(--surface)', strokeWidth: 2 }}
            activeDot={{ r: 6, fill: 'var(--accent)', stroke: 'var(--surface)', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
