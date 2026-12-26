import { useWide } from '@/lib/useWide'
import { Money, Wallet } from '@phosphor-icons/react'
import { Block, DotColumns, SplitBar, type Tone } from '@/components/kit'
import { Trend } from '@/components/shared/Trend'
import { formatINR } from '@/lib/format'
import { useAdmissions, useCollectionByMethod, useFinanceMonthly, usePaymentsInRange, useRetention } from '../finance-api'
import { todayIst } from '../ist'
import { ProfitChart } from '../finance/ProfitChart'

const METHOD: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other' }
const SHARE_TONES: Tone[] = ['accent', 'lilac', 'pink', 'yellow', 'orange', 'brown']
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const TIMES = ['<10am', '10–2', '2–6', '6pm+']

/** The change against last month, as a symbol; words only when there is nothing to compare. */
function since(now: number, before: number | null | undefined, unit = '%') {
  if (before === null || before === undefined) return 'First month'
  const diff = unit === 'pp' ? Math.round((now - before) * 10) / 10 : before === 0 ? null : Math.round(((now - before) / Math.abs(before)) * 100)
  if (diff === null) return 'Nothing last month'
  const size = Math.abs(diff)
  const said = `${size}${unit === 'pp' ? (size === 1 ? ' point' : ' points') : '%'}`
  return <Trend direction={diff > 0 ? 'up' : diff < 0 ? 'down' : 'level'} value={unit === 'pp' ? `${size} pts` : `${size}%`}
    label={diff === 0 ? 'Level with last month' : `${diff > 0 ? 'Up' : 'Down'} ${said} on last month`} />
}

/** Money taken per weekday and per time of day, in Indian time. */
function whenPaid(payments: { amount: number | string; status: string; paid_at: string | null; created_at: string }[]) {
  const day = DAYS.map(() => 0)
  const time = TIMES.map(() => 0)
  for (const p of payments) {
    if (p.status !== 'SUCCESS') continue
    const d = new Date(new Date(p.paid_at ?? p.created_at).getTime() + 5.5 * 3600_000)
    const h = d.getUTCHours()
    day[(d.getUTCDay() + 6) % 7] += Number(p.amount)
    time[h < 10 ? 0 : h < 14 ? 1 : h < 18 ? 2 : 3] += Number(p.amount)
  }
  return { day, time }
}

/** The month at a glance: four figures with their change, where the money came from, when people pay, then the months. */
export function OverviewReport() {
  const wide = useWide()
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

  const collected = cur ? formatINR(cur.collected) : '–'
  const net = cur ? formatINR(cur.net) : '–'
  const joined = aCur ? String(aCur.first_memberships) : '–'
  const stayed = rCur?.retention_rate != null ? `${rCur.retention_rate}%` : '–'
  const fit = [collected, net, joined, stayed].reduce((x, y) => (y.length > x.length ? y : x))

  const slices = (methods.data ?? []).filter((x) => x.collected > 0).sort((x, y) => y.collected - x.collected)
  const total = slices.reduce((s, x) => s + x.collected, 0)
  const when = payments.data && whenPaid(payments.data)
  const top = (values: number[]) => values.indexOf(Math.max(...values))
  const paid = !!when && when.day.some((v) => v > 0)

  return (
    <div className="flex flex-col gap-[var(--tile-gap)]">
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <Block tone="orange" icon={Money} label="Collected" figure={collected} fit={fit} loading={money.isPending} note={cur ? since(cur.collected, prev?.collected) : undefined} />
        <Block tone="lilac" label="Profit" figure={net} fit={fit} loading={money.isPending} note={cur ? since(cur.net, prev?.net) : undefined} />
        <Block tone="pink" label="New plans" figure={joined} fit={fit} loading={admissions.isPending} note={aCur ? since(aCur.first_memberships, aPrev?.first_memberships) : undefined} />
        <Block tone="yellow" label="Stayed" figure={stayed} fit={fit} loading={retention.isPending} note={rCur?.retention_rate != null ? since(rCur.retention_rate, rPrev?.retention_rate, 'pp') : undefined} />
      </div>

      {methods.isError ? (
        <p role="alert" className="text-base">Couldn’t load methods. <button onClick={() => methods.refetch()} className="min-h-11 underline">Try again</button></p>
      ) : (
        <Block size="wide" icon={Wallet} label="By method" loading={methods.isPending}
          figure={total ? `${Math.round((slices[0].collected / total) * 100)}%` : '–'}
          note={total ? METHOD[slices[0].payment_method] ?? slices[0].payment_method : 'No payments yet'}
          visual={total ? <SplitBar label="Collected by method" segments={slices.map((x, i) => ({ label: METHOD[x.payment_method] ?? x.payment_method, value: x.collected, text: formatINR(x.collected), tone: SHARE_TONES[i % 6] }))} /> : undefined} />
      )}

      {payments.isError ? (
        <p role="alert" className="text-base">Couldn’t load payments. <button onClick={() => payments.refetch()} className="min-h-11 underline">Try again</button></p>
      ) : (
        <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
          <Block label="Best day" loading={payments.isPending} figure={paid ? DAYS[top(when.day)] : '–'}
            note={paid ? formatINR(Math.max(...when.day)) : 'No payments yet'}
            visual={paid && wide ? <DotColumns caption="Money taken by weekday this month" data={DAYS.map((label, i) => ({ label, value: when.day[i] }))} highlight={top(when.day)} /> : undefined} />
          <Block label="Best time" loading={payments.isPending} figure={paid ? TIMES[top(when.time)] : '–'}
            note={paid ? formatINR(Math.max(...when.time)) : 'No payments yet'}
            visual={paid && wide ? <DotColumns caption="Money taken by time of day this month" data={TIMES.map((label, i) => ({ label, value: when.time[i] }))} highlight={top(when.time)} /> : undefined} />
        </div>
      )}

      <ProfitChart months={6} />
    </div>
  )
}
