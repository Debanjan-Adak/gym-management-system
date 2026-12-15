import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import { formatINR } from '@/lib/format'

export const METHOD_LABEL: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other' }
const SLICE = ['var(--success)', 'var(--accent)', 'var(--info)', 'var(--occ-mid-bg)', 'var(--text-faint)']

/** Money by how it was paid: a donut and a legend with amounts and percents, the way the reference's reports show a share. */
export function MethodDonut({ slices, empty }: { slices: { method: string; amount: number }[]; empty: string }) {
  const list = slices.filter((x) => x.amount > 0).sort((x, y) => y.amount - x.amount)
  const total = list.reduce((s, x) => s + x.amount, 0)
  if (list.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">{empty}</p>
  const pct = (n: number) => Math.round((n / total) * 100)
  const colour = (i: number) => SLICE[Math.min(i, SLICE.length - 1)]
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="size-40 shrink-0 sm:size-44" role="img" aria-label={list.map((x) => `${METHOD_LABEL[x.method] ?? x.method} ${pct(x.amount)} percent`).join(', ')}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={list} dataKey="amount" nameKey="method" innerRadius="62%" outerRadius="100%" paddingAngle={2} stroke="none" isAnimationActive={false}>
              {list.map((x, i) => <Cell key={x.method} fill={colour(i)} />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full min-w-0 flex-1 divide-y divide-dashed divide-border">
        {list.map((x, i) => (
          <li key={x.method} className="flex items-center gap-3 py-2.5">
            <span className="size-3 shrink-0 rounded-full" style={{ background: colour(i) }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate font-semibold">{METHOD_LABEL[x.method] ?? x.method}</span>
            <span className="tabular-nums text-[var(--text-muted)]">{formatINR(x.amount)}</span>
            <span className="w-12 text-right font-bold tabular-nums">{pct(x.amount)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
