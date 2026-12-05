/** Shared look for every Recharts chart: readable ticks (12px, muted not faint: older eyes), app-style tooltip. */
export const chartTick = { fill: 'var(--text-muted)', fontSize: 12, fontWeight: 600 }

export const chartGrid = { vertical: false, stroke: 'var(--chart-grid)', strokeOpacity: 0.5, strokeDasharray: '2 6' } as const

export const chartTooltip = {
  contentStyle: {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-md)',
    color: 'var(--text)',
    fontSize: 14,
    padding: '10px 12px',
    boxShadow: 'none',
  },
  labelStyle: { color: 'var(--text-muted)', marginBottom: 4 },
  itemStyle: { fontFamily: 'var(--font-dot)', color: 'var(--text)', padding: 0 },
  cursor: { stroke: 'var(--text-faint)', strokeDasharray: '3 3' },
} as const

/** Fixed-height placeholder so the page does not jump while a chart loads. */
export const chartSkeletonClass = 'skeleton rounded-[var(--radius-lg)]'
