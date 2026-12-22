import { Delta, Kpi } from '@/components/shared/KpiTile'
import { TONE } from '@/components/shared/StatTile'
import { formatINR } from '@/lib/format'
import { useAdmissions, useCollectionByMethod, useFinanceMonthly, usePaymentsInRange, useRetention } from '../finance-api'
import { todayIst } from '../ist'
import { PayDots } from '../finance/BentoCharts'
import { MethodDonut } from '../finance/MethodDonut'
import { ProfitChart } from '../finance/ProfitChart'


/** The month at a glance, in the reference's order: three or four figures with their change, where the money came from, then the months. */
export function OverviewReport() {
  const today = todayIst()
  const money = useFinanceMonthly(2)
  const retention = useRetention(2)
  const admissions = useAdmissions('month', 2)
  const thisMonth = { from: `${today.slice(0, 7)}-01`, to: today }
  const methods = useCollectionByMethod(thisMonth)
  const payments = usePaymentsInRange(thisMonth)

  const m = money.data
  const cur = m?.[m.length - 1]
  const prev = m && m.length > 1 ? m[m.length - 2] : undefined
  const r = retention.data
  const rCur = r?.[r.length - 1]
  const rPrev = r && r.length > 1 ? r[r.length - 2] : undefined
  const a = admissions.data
  const aCur = a?.[a.length - 1]
  const aPrev = a && a.length > 1 ? a[a.length - 2] : undefined

  const slices = (methods.data ?? []).map((x) => ({ method: x.payment_method, amount: x.collected }))

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <Kpi tone={TONE.refOrange} label="Collected" value={cur ? formatINR(cur.collected) : '–'} loading={money.isPending}>
          {cur && <Delta now={cur.collected} before={prev?.collected} />}
        </Kpi>
        <Kpi tone={TONE.refLilac} label="Kept after costs" value={cur ? formatINR(cur.net) : '–'} loading={money.isPending}>
          {cur && <Delta now={cur.net} before={prev?.net} />}
        </Kpi>
        <Kpi tone={TONE.refPink} label="New memberships" value={aCur ? String(aCur.first_memberships) : '–'} loading={admissions.isPending}>
          {aCur && <Delta now={aCur.first_memberships} before={aPrev?.first_memberships} />}
        </Kpi>
        <Kpi tone={TONE.refYellow} label="Stayed" value={rCur?.retention_rate != null ? `${rCur.retention_rate}%` : '–'} loading={retention.isPending}>
          {rCur?.retention_rate != null && <Delta now={rCur.retention_rate} before={rPrev?.retention_rate} unit="pp" />}
        </Kpi>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <section aria-label="Where the collections came from" className="rounded-[var(--radius-lg)] border bg-card p-4">
          <h2 className="text-lg font-extrabold">Where the collections came from</h2>
          <p className="mt-1 text-sm font-medium text-[var(--text-muted)]">This month, by how it was paid</p>
          <div className="mt-3"><MethodDonut slices={slices} empty="No payments this month yet" /></div>
        </section>

        <section aria-label="Month by month" className="rounded-[var(--radius-lg)] border bg-card p-4">
          <ProfitChart months={6} />
        </section>

        <section aria-label="When people pay" className="flex flex-col rounded-[var(--radius-lg)] border bg-card p-4 [--ring-gap:var(--card)] lg:col-span-2">
          <h2 className="text-lg font-extrabold">When people pay</h2>
          <p className="mb-3 mt-1 text-sm font-medium text-[var(--text-muted)]">This month</p>
          {payments.isPending ? (
            <div aria-busy="true" aria-label="Loading payments" className="skeleton h-40 rounded-[var(--radius-md)]" />
          ) : payments.isError ? (
            <p role="alert" className="text-sm text-muted-foreground">Couldn't load payments. <button onClick={() => payments.refetch()} className="underline">Try again</button></p>
          ) : (
            <PayDots payments={payments.data} />
          )}
        </section>
      </div>
    </div>
  )
}
