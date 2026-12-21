import { Fire, X } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { chartGrid, chartTick, chartTooltip } from '@/components/shared/chartStyle'
import { DateNav } from '@/components/shared/DateNav'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Amount, CompactRow, ListCard, StatStrip } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { AddFoodSheet } from './AddFoodSheet'
import { useUserId } from '../member/api'
import {
  add, MEALS, nutrientsOf, useDayLog, useLogActions, useMyTarget, useRangeLog, ZERO,
  type Target,
} from './nutrition-api'
import { btn } from '@/components/shared/styles'

const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const kc = (n: number) => Math.round(n).toLocaleString('en-IN')
type View = 'day' | 'week' | 'month'

/** The Monday-to-Sunday week, or the calendar month, that holds the day. */
function rangeOf(view: View, day: string) {
  if (view === 'day') return { from: day, to: day }
  if (view === 'week') {
    const dow = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
    const from = shift(day, -dow)
    return { from, to: shift(from, 6) }
  }
  const from = `${day.slice(0, 7)}-01`
  const next = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 1))
  return { from, to: shift(next.toISOString().slice(0, 10), -1) }
}
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' })
const rangeLabel = (view: View, r: { from: string; to: string }) =>
  view === 'day' ? (r.from === istToday() ? 'Today' : r.from === shift(istToday(), -1) ? 'Yesterday' : fmt(r.from, { weekday: 'short', day: 'numeric', month: 'short' }))
    : view === 'week' ? `${fmt(r.from, { day: 'numeric', month: 'short' })} – ${fmt(r.to, { day: 'numeric', month: 'short' })}`
      : fmt(r.from, { month: 'long', year: 'numeric' })

function Summary({ range, view, target, onOpenDay }: { range: { from: string; to: string }; view: View; target: Target | null; onOpenDay: (d: string) => void }) {
  const log = useRangeLog(range.from, range.to)
  const days = useMemo(() => {
    const by = new Map<string, ReturnType<typeof add>>()
    for (const r of log.data ?? []) if (r.foods) by.set(r.eaten_on, add(by.get(r.eaten_on) ?? ZERO, nutrientsOf(r.foods, Number(r.grams))))
    const out: { d: string; n: ReturnType<typeof add> | null }[] = []
    for (let d = range.from; d <= range.to; d = shift(d, 1)) out.push({ d, n: by.get(d) ?? null })
    return out
  }, [log.data, range.from, range.to])
  const logged = days.filter((x) => x.n)
  const avg = (k: keyof typeof ZERO) => (logged.length ? logged.reduce((t, x) => t + x.n![k], 0) / logged.length : 0)
  const data = days.map((x) => ({ d: x.d, label: fmt(x.d, view === 'week' ? { weekday: 'short' } : { day: 'numeric' }), kcal: x.n ? Math.round(x.n.kcal) : 0 }))

  return (
    <>
      <StatStrip loading={log.isPending} items={[
        { label: 'Average calories', value: `${kc(avg('kcal'))} kcal` },
        { label: 'Days logged', value: `${logged.length} of ${days.length}` },
      ]} />
      <section aria-label="Calories each day" className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4">
        <h2 className="mb-3 inline-flex items-center gap-2 text-lg font-extrabold"><Fire size={20} aria-hidden="true" />Calories each day</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
              <CartesianGrid {...chartGrid} />
              <XAxis dataKey="label" tick={chartTick} axisLine={false} tickLine={false} interval={view === 'month' ? 2 : 0} />
              <YAxis tick={chartTick} axisLine={false} tickLine={false} width={48} />
              <Tooltip {...chartTooltip} cursor={{ fill: 'var(--surface-2)' }} formatter={(v) => [`${kc(Number(v))} kcal`, 'Eaten']} labelFormatter={(_, p) => (p?.[0] ? fmt(p[0].payload.d, { weekday: 'long', day: 'numeric', month: 'short' }) : '')} />
              {target && <ReferenceLine y={target.kcal} stroke="var(--text-muted)" strokeDasharray="4 4" label={{ value: 'Target', fill: 'var(--text-muted)', fontSize: 12, position: 'insideTopRight' }} />}
              <Bar dataKey="kcal" fill="var(--success)" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        {logged.length === 0 && !log.isPending && <p className="mt-2 text-sm text-muted-foreground">Nothing logged in this {view}.</p>}
      </section>
      <ListCard title="Day by day" empty={logged.length === 0 ? 'Nothing logged' : undefined}>
        {[...logged].reverse().map((x) => (
          <button key={x.d} type="button" onClick={() => onOpenDay(x.d)} className="block w-full text-left">
            <CompactRow
              title={fmt(x.d, { weekday: 'long', day: 'numeric', month: 'short' })}
              value={<Amount value={kc(x.n!.kcal)} suffix="kcal" />}
            />
          </button>
        ))}
      </ListCard>
    </>
  )
}

/** The day: one big number (calories left) and one bar, then what was eaten, grouped by meal. Targets and macros sit behind one disclosure.
 *  Remove a food with its button, or swipe it right. */
function DayView({ day, target, missing, loading }: { day: string; target: Target | null; missing: string[]; loading: boolean }) {
  const log = useDayLog(day)
  const { remove } = useLogActions(day)
  const rows = log.data ?? []
  const total = rows.reduce((t, r) => (r.foods ? add(t, nutrientsOf(r.foods, Number(r.grams))) : t), ZERO)
  const left = (target?.kcal ?? 0) - total.kcal
  const used = target ? Math.min(total.kcal / target.kcal, 1) : 0
  const goal = target?.goal === 'lose' ? 'to lose fat' : target?.goal === 'gain' ? 'to build muscle' : 'to hold your weight'
  return (
    <>
      <section aria-label="Calories" aria-busy={loading || log.isPending || undefined}>
        <p className="text-base text-muted-foreground">{target ? (left >= 0 ? 'kcal left' : 'kcal over') : 'kcal eaten'}</p>
        <p className="dot-num mt-2 text-6xl">{loading || log.isPending ? '–' : kc(target ? Math.abs(left) : total.kcal)}</p>
        {target ? (
          <>
            <div role="progressbar" aria-label="Calories eaten" aria-valuemin={0} aria-valuemax={Math.round(target.kcal)} aria-valuenow={Math.round(total.kcal)} className="mt-4 h-4 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full" style={{ width: `${used * 100}%`, background: left < 0 ? 'var(--danger)' : 'var(--accent)' }} />
            </div>
            <p className="mt-2 text-base tabular-nums">{kc(total.kcal)} of {kc(target.kcal)} kcal, protein {Math.round(total.protein_g)} of {Math.round(target.protein_g)} g</p>
          </>
        ) : !loading && (
          <Link to="/member/profile" className="mt-2 inline-flex min-h-11 items-center text-base font-semibold underline">Add your {missing.join(', ') || 'details'} for a daily target</Link>
        )}
      </section>

      <div className="mt-6 flex flex-col gap-4">
        {MEALS.map((m) => {
          const items = rows.filter((r) => r.meal === m.id)
          if (items.length === 0) return null
          return (
            <ListCard key={m.id} title={m.label}>
              {items.map((r) => (
                <CompactRow
                  key={r.id}
                  title={r.foods?.name ?? 'Food'}
                  meta={`${Number(r.grams)} g`}
                  swipe={{ label: 'Remove', side: 'right', danger: true, instant: true, onAction: () => remove.mutate(r.id) }}
                  value={<span className="text-base font-semibold tabular-nums">{r.foods ? Math.round(nutrientsOf(r.foods, Number(r.grams)).kcal) : 0} kcal</span>}
                  action={<button type="button" aria-label={`Remove ${r.foods?.name ?? 'food'}`} onClick={() => remove.mutate(r.id)} className={btn('quiet', 'icon')}><X size={18} aria-hidden="true" /></button>}
                />
              ))}
            </ListCard>
          )
        })}
        {!log.isPending && rows.length === 0 && <p className="py-6 text-center text-base text-muted-foreground">Nothing logged yet. Tap Add food.</p>}
      </div>

      {target && (
        <details className="mt-6 rounded-[var(--radius-lg)] border bg-card">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-base font-semibold">Targets and macros</summary>
          <dl className="grid grid-cols-3 gap-3 px-4 pb-4 text-base tabular-nums">
            <div><dt className="text-muted-foreground">Protein</dt><dd className="font-semibold">{Math.round(total.protein_g)} / {Math.round(target.protein_g)} g</dd></div>
            <div><dt className="text-muted-foreground">Carbs</dt><dd className="font-semibold">{Math.round(total.carbs_g)} / {Math.round(target.carbs_g)} g</dd></div>
            <div><dt className="text-muted-foreground">Fat</dt><dd className="font-semibold">{Math.round(total.fat_g)} / {Math.round(target.fat_g)} g</dd></div>
          </dl>
          <p className="px-4 pb-4 text-base text-muted-foreground">An estimate {goal}, from your height, weight, age and activity. Not medical advice.</p>
        </details>
      )}
    </>
  )
}

export default function NutritionPage() {
  const today = istToday()
  const userId = useUserId()
  const [view, setView] = useState<View>('day')
  const [day, setDay] = useState(today)
  const [adding, setAdding] = useState(false)
  const t = useMyTarget(userId)
  const target = t.data?.target ?? null
  const range = rangeOf(view, day)
  const step = (n: number) => setDay((d) => (view === 'day' ? shift(d, n) : view === 'week' ? shift(d, 7 * n) : new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 10)))
  const limit = shift(today, -400)

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 [&>:last-child]:-my-1">
        <h1 className="text-4xl font-black">Nutrition</h1>
        <AddAction label="Add food" onClick={() => { setView('day'); setAdding(true) }} />
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <FilterTabs label="Period" value={view} onChange={setView} tabs={[{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]} />
        <DateNav
          unit={view}
          label={rangeLabel(view, range)}
          onPrev={() => step(-1)}
          onNext={() => step(1)}
          canPrev={range.from > limit}
          canNext={range.to < today}
          pick={{ value: day, max: today, min: limit, onPick: (d) => d && setDay(d) }}
        />
      </div>

      {view === 'day'
        ? <DayView day={day} target={target} missing={t.data?.missing ?? []} loading={t.isPending} />
        : <Summary range={range} view={view} target={target} onOpenDay={(d) => { setDay(d); setView('day') }} />}

      <AddFoodSheet open={adding} onClose={() => setAdding(false)} day={day} />
    </>
  )
}
