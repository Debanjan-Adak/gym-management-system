import { useWide } from '@/lib/useWide'
import { Money, Wallet } from '@phosphor-icons/react'
import { Block, DotColumns, PieSplit } from '@/components/kit'
import { shortMoney } from '@/components/kit/geometry'
import { Trend } from '@/components/shared/Trend'
import { formatINR } from '@/lib/format'
import { useAdmissions, useCollectionByMethod, useFinanceMonthly, usePaymentsInRange, useRetention } from '../finance-api'
import { todayIst } from '../ist'
import { ProfitChart } from '../finance/ProfitChart'

const METHOD: Record<string, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', BANK_TRANSFER: 'Bank transfer', ONLINE_GATEWAY: 'Online', OTHER: 'Other' }
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const TIMES = ['<10am', '10–2', '2–6', '6pm+']
/** A small tile sizes its figure by its own characters; on a phone this cap is low enough that a day and a time come out alike. */
const SAME_SIZE = 'max-lg:[--fig-cap:2.25rem]'

/** ₹1,25,000 as "₹1.25 L", so the pill fits a tile half a phone wide. */
const shortINR = (n: number) => {
  const { figure, unit } = shortMoney(formatINR(n))
  return unit ? `${figure} ${unit}` : figure
}

/** The change against last month, as a symbol and a number. Nothing to show when there is no month before. */
function since(now: number, before: number | null | undefined, { unit = '%', plain = String }: { unit?: '%' | 'pp'; plain?: (n: number) => string } = {}) {
  if (before === null || before === undefined) return undefined
  // From nothing there is no percent, so the difference itself is shown.
  const flat = unit === '%' && before === 0 && now !== 0
  const diff = unit === 'pp' ? Math.round((now - before) * 10) / 10 : flat ? now : before === 0 ? 0 : Math.round(((now - before) / Math.abs(before)) * 100)
  const size = Math.abs(diff)
  const value = flat ? plain(size) : unit === 'pp' ? `${size} ${size === 1 ? 'pt' : 'pts'}` : `${size}%`
  const said = flat ? value : unit === 'pp' ? `${size} ${size === 1 ? 'point' : 'points'}` : value
  return <Trend direction={diff > 0 ? 'up' : diff < 0 ? 'down' : 'level'} value={value}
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

  const slices = (methods.data ?? []).filter((x) => x.collected > 0)
  const total = slices.reduce((s, x) => s + x.collected, 0)
  const when = payments.data && whenPaid(payments.data)
  const top = (values: number[]) => values.indexOf(Math.max(...values))
  const paid = !!when && when.day.some((v) => v > 0)
  const bestDay = paid ? DAYS[top(when.day)] : '–'
  const bestTime = paid ? TIMES[top(when.time)] : '–'
  const bestFit = bestTime.length > bestDay.length ? bestTime : bestDay

  return (
    <div className="flex flex-col gap-[var(--tile-gap)]">
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <Block tone="money" icon={Money} label="Collected" figure={collected} fit={fit} loading={money.isPending} note={cur ? since(cur.collected, prev?.collected, { plain: shortINR }) : '\u00a0'} />
        <Block tone={cur && cur.net < 0 ? undefined : 'lilac'} owed={!!cur && cur.net < 0} label={cur && cur.net < 0 ? 'Loss' : 'Profit'} figure={net} fit={fit} loading={money.isPending} note={cur ? since(cur.net, prev?.net, { plain: shortINR }) : '\u00a0'} />
        <Block tone="pink" label="New plans" figure={joined} fit={fit} loading={admissions.isPending} note={aCur ? since(aCur.first_memberships, aPrev?.first_memberships) : '\u00a0'} />
        <Block tone="yellow" label="Stayed" figure={stayed} fit={fit} loading={retention.isPending} note={rCur?.retention_rate != null ? since(rCur.retention_rate, rPrev?.retention_rate, { unit: 'pp' }) : retention.isPending ? '\u00a0' : undefined} />
      </div>

      {/* One row of equal cards: three across on a wide PC, the method card over the other two below that. */}
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] xl:grid-cols-3">
        {methods.isLoadingError ? (
          <p role="alert" className="col-span-2 text-base xl:col-span-1">Couldn’t load methods. <button onClick={() => methods.refetch()} className="min-h-11 underline">Try again</button></p>
        ) : (
          <Block className="col-span-2 xl:col-span-1" icon={Wallet} label="By method" loading={methods.isPending}
            note={total ? undefined : 'No payments yet'}
            visual={total ? <PieSplit stackOnXl label="Collected by method" format={formatINR} slices={slices.map((x) => ({ label: METHOD[x.payment_method] ?? x.payment_method, value: x.collected }))} /> : undefined} />
        )}
        {payments.isLoadingError ? (
          <p role="alert" className="col-span-2 text-base">Couldn’t load payments. <button onClick={() => payments.refetch()} className="min-h-11 underline">Try again</button></p>
        ) : (
          <>
            <Block className={SAME_SIZE} label="Best day" loading={payments.isPending} figure={bestDay} fit={bestFit}
              note={!paid ? 'No payments yet' : wide ? formatINR(Math.max(...when.day)) : undefined}
              visual={payments.isPending && wide ? <div className="h-[11.75rem]" /> : paid && wide ? <DotColumns caption="Money taken by weekday this month" data={DAYS.map((label, i) => ({ label, value: when.day[i] }))} highlight={top(when.day)} /> : undefined} />
            <Block className={SAME_SIZE} label="Best time" loading={payments.isPending} figure={bestTime} fit={bestFit}
              note={!paid ? 'No payments yet' : wide ? formatINR(Math.max(...when.time)) : undefined}
              visual={payments.isPending && wide ? <div className="h-[11.75rem]" /> : paid && wide ? <DotColumns caption="Money taken by time of day this month" data={TIMES.map((label, i) => ({ label, value: when.time[i] }))} highlight={top(when.time)} /> : undefined} />
          </>
        )}
      </div>

      <ProfitChart months={6} />
    </div>
  )
}
