import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { shortDay } from './progress-api'

/** One measurement over time: a single 2px line with dots, a crosshair tooltip, and a recessive grid.
 *  One series, so no legend; the card title names it. */
export function MeasurementChart({ points, unit, label }: { points: { date: string; value: number }[]; unit: string; label: string }) {
  const values = points.map((p) => p.value)
  const pad = Math.max(1, (Math.max(...values) - Math.min(...values)) * 0.2)
  const tick = { fill: 'var(--text-faint)', fontSize: 12, fontWeight: 600 }
  return (
    <div className="h-44 lg:h-52" role="img" aria-label={`${label} over time, ${points.length} readings`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
          <XAxis dataKey="date" tickFormatter={shortDay} tick={tick} axisLine={false} tickLine={false} minTickGap={24} />
          <YAxis
            tick={tick}
            axisLine={false}
            tickLine={false}
            width={48}
            domain={[Math.floor(Math.min(...values) - pad), Math.ceil(Math.max(...values) + pad)]}
            allowDecimals={false}
          />
          <Tooltip
            cursor={{ stroke: 'var(--text-faint)' }}
            contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, color: 'var(--text)' }}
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
