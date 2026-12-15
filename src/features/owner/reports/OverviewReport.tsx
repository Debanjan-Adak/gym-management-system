import { ArrowDownRight, ArrowUpRight } from '@phosphor-icons/react'
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import { DotText } from '@/components/shared/Figure'
import { TILE, TILE_LABEL, TILE_LOADING } from '@/components/shared/StatTile'
import { formatINR } from '@/lib/format'
import { useAdmissions, useCollectionByMethod, useFinanceMonthly, useRetention } from '../finance-api'
import { todayIst } from '../ist'
import { ProfitChart } from '../finance/ProfitChart'

const METHOD: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other' }
const SLICE = ['var(--success)', 'var(--accent)', 'var(--info)', 'var(--occ-mid-bg)', 'var(--text-faint)']

/** Change against last month: an arrow and a percent, green when up, red when down, the same on every report. */
function Delta({ now, before, unit = '%' }: { now: number; before: number | null | undefined; unit?: string }) {
  if (before === null || before === undefined) return <p className="text-sm font-semibold text-[var(--text-muted)]">No month before to compare</p>
  const pct = before === 0 ? null : Math.round(((now - before) / Math.abs(before)) * 100)
  const diff = unit === 'pp' ? Math.round((now - before) * 10) / 10 : pct
  if (diff === null) return <p className="text-sm font-semibold text-[var(--text-muted)]">Nothing last month</p>
  const up = diff >= 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <p className={`inline-flex items-center gap-1 text-sm font-bold tabular-nums ${up ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
      <Icon size={16} weight="bold" aria-hidden="true" />
      {up ? '+' : '−'}{Math.abs(diff)}{unit === 'pp' ? ' pts' : '%'} <span className="font-semibold text-[var(--text-muted)]">since last month</span>
    </p>
  )
}

function Kpi({ label, value, loading, children }: { label: string; value: string; loading: boolean; children: React.ReactNode }) {
  return (
    <div aria-busy={loading || undefined} className={`${TILE} ${loading ? TILE_LOADING : ''} gap-2`}>
      <p className={TILE_LABEL}>{label}</p>
      <p className="dot-num mt-auto whitespace-nowrap text-[2.75rem] lg:text-[3.5rem]"><DotText value={value} /></p>
      {children}
    </div>
  )
}

/** The month at a glance, in the reference's order: three or four figures with their change, where the money came from, then the months. */
export function OverviewReport() {
  const today = todayIst()
  const money = useFinanceMonthly(2)
  const retention = useRetention(2)
  const admissions = useAdmissions('month', 2)
  const methods = useCollectionByMethod({ from: `${today.slice(0, 7)}-01`, to: today })

  const m = money.data
  const cur = m?.[m.length - 1]
  const prev = m && m.length > 1 ? m[m.length - 2] : undefined
  const r = retention.data
  const rCur = r?.[r.length - 1]
  const rPrev = r && r.length > 1 ? r[r.length - 2] : undefined
  const a = admissions.data
  const aCur = a?.[a.length - 1]
  const aPrev = a && a.length > 1 ? a[a.length - 2] : undefined

  const slices = (methods.data ?? []).filter((x) => x.collected > 0).sort((x, y) => y.collected - x.collected)
  const total = slices.reduce((s, x) => s + x.collected, 0)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <Kpi label="Collected" value={cur ? formatINR(cur.collected) : '–'} loading={money.isPending}>
          {cur && <Delta now={cur.collected} before={prev?.collected} />}
        </Kpi>
        <Kpi label="Kept after costs" value={cur ? formatINR(cur.net) : '–'} loading={money.isPending}>
          {cur && <Delta now={cur.net} before={prev?.net} />}
        </Kpi>
        <Kpi label="New memberships" value={aCur ? String(aCur.first_memberships) : '–'} loading={admissions.isPending}>
          {aCur && <Delta now={aCur.first_memberships} before={aPrev?.first_memberships} />}
        </Kpi>
        <Kpi label="Stayed" value={rCur?.retention_rate != null ? `${rCur.retention_rate}%` : '–'} loading={retention.isPending}>
          {rCur?.retention_rate != null && <Delta now={rCur.retention_rate} before={rPrev?.retention_rate} unit="pp" />}
        </Kpi>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <section aria-label="Where the money came from" className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <h2 className="text-lg font-extrabold">Where the money came from</h2>
          <p className="mt-1 text-sm font-medium text-[var(--text-muted)]">This month, by how it was paid</p>
          {slices.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No payments this month yet</p>
          ) : (
            <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row">
              <div className="size-44 shrink-0" role="img" aria-label={slices.map((x) => `${METHOD[x.payment_method] ?? x.payment_method} ${Math.round((x.collected / total) * 100)} percent`).join(', ')}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={slices} dataKey="collected" nameKey="payment_method" innerRadius="62%" outerRadius="100%" paddingAngle={2} stroke="none" isAnimationActive={false}>
                      {slices.map((x, i) => <Cell key={x.payment_method} fill={SLICE[Math.min(i, SLICE.length - 1)]} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="w-full min-w-0 flex-1 divide-y divide-dashed divide-border">
                {slices.map((x, i) => (
                  <li key={x.payment_method} className="flex items-center gap-3 py-2.5">
                    <span className="size-3 shrink-0 rounded-full" style={{ background: SLICE[Math.min(i, SLICE.length - 1)] }} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{METHOD[x.payment_method] ?? x.payment_method}</span>
                    <span className="tabular-nums text-[var(--text-muted)]">{formatINR(x.collected)}</span>
                    <span className="w-12 text-right font-bold tabular-nums">{Math.round((x.collected / total) * 100)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section aria-label="Month by month" className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <ProfitChart months={6} />
        </section>
      </div>
    </div>
  )
}
