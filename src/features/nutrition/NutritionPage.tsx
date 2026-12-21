import { Barbell, Coffee, Cookie, Drop, Fire, ForkKnife, Grains, MoonStars, Target as TargetIcon } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { chartGrid, chartTick, chartTooltip } from '@/components/shared/chartStyle'
import { DateNav } from '@/components/shared/DateNav'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Amount, CompactRow, ListCard, StatStrip } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { AddFoodSheet } from './AddFoodSheet'
import { useUserId } from '../member/api'
import {
  add, MEALS, nutrientsOf, useDayLog, useLogActions, useMyTarget, useRangeLog, ZERO,
  type Meal, type Target,
} from './nutrition-api'
import { btn } from '@/components/shared/styles'
import { TONE } from '@/components/shared/StatTile'

const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const g = (n: number) => `${Math.round(n)} g`
const kc = (n: number) => Math.round(n).toLocaleString('en-IN')
type View = 'day' | 'week' | 'month'
const MEAL_ICON: Record<Meal, typeof Coffee> = { BREAKFAST: Coffee, LUNCH: ForkKnife, DINNER: MoonStars, SNACK: Cookie }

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

/** What the calculator worked out for this member, or what it still needs from them. */
function TargetCard({ target, missing, loading }: { target: Target | null; missing: string[]; loading: boolean }) {
  const box = 'rounded-[var(--radius-lg)] border bg-card p-4'
  if (loading) return <div className={`${box} skeleton h-40`} aria-busy="true" />
  if (!target) {
    return (
      <section aria-labelledby="target" className={box}>
        <h2 id="target" className="mb-1 inline-flex items-center gap-2 text-lg font-extrabold"><TargetIcon size={20} aria-hidden="true" />Your daily target</h2>
        <p className="mb-3 text-sm text-muted-foreground">To work out your calories and protein we need your {missing.join(', ')}. Add them to your health profile.</p>
        <Link to="/member/profile" className={btn('secondary', 'lg')}>Open my profile</Link>
      </section>
    )
  }
  const goal = target.goal === 'lose' ? 'to lose fat, 500 kcal under what you burn' : target.goal === 'gain' ? 'to build muscle, 300 kcal over what you burn' : 'to hold your weight'
  return (
    <section aria-labelledby="target" className={box}>
      <h2 id="target" className="mb-1 inline-flex items-center gap-2 text-lg font-extrabold"><TargetIcon size={20} aria-hidden="true" />Your daily target</h2>
      <p className="amount text-4xl font-black tabular-nums">{kc(target.kcal)} <span className="text-base font-semibold text-muted-foreground">kcal</span></p>
      <p className="mt-1 text-sm text-muted-foreground">Set {goal}. You burn about {kc(target.tdee)} kcal a day (resting {kc(target.bmr)}).</p>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
        <div><dt className="inline-flex items-center gap-2 text-muted-foreground"><Barbell size={16} aria-hidden="true" />Protein</dt><dd className="font-semibold tabular-nums">{g(target.protein_g)}</dd></div>
        <div><dt className="inline-flex items-center gap-2 text-muted-foreground"><Grains size={16} aria-hidden="true" />Carbs</dt><dd className="font-semibold tabular-nums">{g(target.carbs_g)}</dd></div>
        <div><dt className="inline-flex items-center gap-2 text-muted-foreground"><Drop size={16} aria-hidden="true" />Fat</dt><dd className="font-semibold tabular-nums">{g(target.fat_g)}</dd></div>
      </dl>
      <p className="mt-4 text-xs text-muted-foreground">An estimate from your height, weight, age and activity. Not medical advice.</p>
    </section>
  )
}

/** Where the calories came from: protein and carbs 4 kcal a gram, fat 9. */
function MacroSplit({ total }: { total: { protein_g: number; carbs_g: number; fat_g: number } }) {
  const parts = [
    { name: 'Protein', kcal: total.protein_g * 4, fill: '#0a0a0a' },
    { name: 'Carbs', kcal: total.carbs_g * 4, fill: 'var(--accent)' },
    { name: 'Fat', kcal: total.fat_g * 9, fill: '#ffffff' },
  ]
  const sum = parts.reduce((t, p) => t + p.kcal, 0)
  return (
    <section aria-label="Where your calories came from" className={`rounded-[var(--radius-lg)] p-4 ${TONE.refLilac}`}>
      <h2 className="mb-3 inline-flex items-center gap-2 rounded-full border border-current px-4 py-1 text-base font-bold"><Grains size={20} aria-hidden="true" />Where calories came from</h2>
      {sum === 0 ? <p className="text-base">Log a meal to see the split.</p> : (
        <div className="flex items-center gap-6">
          <div className="size-32 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={parts} dataKey="kcal" innerRadius="62%" outerRadius="100%" stroke="none" isAnimationActive={false}>
                  {parts.map((p) => <Cell key={p.name} fill={p.fill} />)}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="flex flex-col gap-2 text-sm">
            {parts.map((p) => (
              <li key={p.name} className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full border border-black/30" style={{ background: p.fill }} /><span className="font-semibold">{p.name}</span><span className="tabular-nums">{Math.round((p.kcal / sum) * 100)}%</span></li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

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
  const onTarget = target ? logged.filter((x) => Math.abs(x.n!.kcal - target.kcal) <= target.kcal * 0.1).length : null
  const data = days.map((x) => ({ d: x.d, label: fmt(x.d, view === 'week' ? { weekday: 'short' } : { day: 'numeric' }), kcal: x.n ? Math.round(x.n.kcal) : 0 }))

  return (
    <>
      <StatStrip loading={log.isPending} items={[
        { label: 'Average calories', value: `${kc(avg('kcal'))} kcal` },
        { label: 'Average protein', value: g(avg('protein_g')) },
        { label: 'Days logged', value: `${logged.length} of ${days.length}` },
        { label: 'Days on target', value: onTarget === null ? '–' : `${onTarget}` },
      ]} />
      <div className="mb-4"><MacroSplit total={{ protein_g: avg('protein_g'), carbs_g: avg('carbs_g'), fat_g: avg('fat_g') }} /></div>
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
      <ListCard title="Day by day" empty={logged.length === 0 ? 'Nothing logged' : undefined} pageSize={0}>
        {[...logged].reverse().map((x) => (
          <button key={x.d} type="button" onClick={() => onOpenDay(x.d)} className="block w-full text-left">
            <CompactRow
              title={fmt(x.d, { weekday: 'long', day: 'numeric', month: 'short' })}
              meta={`Protein ${g(x.n!.protein_g)} · carbs ${g(x.n!.carbs_g)} · fat ${g(x.n!.fat_g)}`}
              value={<Amount value={kc(x.n!.kcal)} suffix="kcal" />}
            />
          </button>
        ))}
      </ListCard>
    </>
  )
}

/** The day: what was eaten against the target, then each meal. Adding food opens in a window. */
const MEAL_TONE: Record<Meal, string> = { BREAKFAST: TONE.refBlue, LUNCH: TONE.refLilac, DINNER: TONE.refYellow, SNACK: TONE.refPink }
const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

/** The seven days (Sunday first) around the chosen day, as circles: the chosen one filled, days after today out of reach. */
function WeekStrip({ day, today, onPick }: { day: string; today: string; onPick: (d: string) => void }) {
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay()
  const days = Array.from({ length: 7 }, (_, i) => shift(day, i - dow))
  return (
    <div role="group" aria-label="Pick a day" className="grid grid-cols-7 gap-1">
      {days.map((d, i) => {
        const on = d === day
        const future = d > today
        return (
          <button
            key={d}
            type="button"
            disabled={future}
            aria-pressed={on}
            aria-label={new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}
            onClick={() => onPick(d)}
            className="flex min-h-14 flex-col items-center justify-center gap-1 disabled:opacity-40"
          >
            <span className="text-sm text-muted-foreground">{DOW[i]}</span>
            <span className={`grid size-10 place-items-center rounded-full border text-base font-semibold tabular-nums ${on ? 'border-transparent bg-foreground text-background' : ''}`}>{Number(d.slice(8))}</span>
          </button>
        )
      })}
    </div>
  )
}

/** The day, laid out like a food diary: calories left as the big number, one bar split by protein, carbs and fat, then a tile per meal.
 *  Tap a meal to list what is in it (swipe a food right to remove it). */
function DayView({ day, today, target, onPick }: { day: string; today: string; target: Target | null; onPick: (d: string) => void }) {
  const log = useDayLog(day)
  const { remove } = useLogActions(day)
  const rows = log.data ?? []
  const total = rows.reduce((t, r) => (r.foods ? add(t, nutrientsOf(r.foods, Number(r.grams))) : t), ZERO)
  const [meal, setMeal] = useState<Meal>('BREAKFAST')
  const goal = target?.kcal ?? 0
  const left = goal - total.kcal
  const parts = [
    { name: 'Protein', kcal: total.protein_g * 4, fill: 'var(--ref-lilac)' },
    { name: 'Carbs', kcal: total.carbs_g * 4, fill: 'var(--ref-yellow)' },
    { name: 'Fat', kcal: total.fat_g * 9, fill: 'var(--ref-pink)' },
  ]
  const base = Math.max(goal, parts.reduce((s, p) => s + p.kcal, 0), 1)
  const items = rows.filter((r) => r.meal === meal)
  return (
    <>
      <WeekStrip day={day} today={today} onPick={onPick} />

      <section aria-label="Calories" className="mt-4">
        <p className="text-base text-muted-foreground">{target ? (left >= 0 ? 'Calories left' : 'Calories over') : 'Calories eaten'}</p>
        <p className="amount text-5xl font-black leading-tight tabular-nums">{kc(target ? Math.abs(left) : total.kcal)} <span className="text-base font-semibold text-muted-foreground">kcal</span></p>
        <div role="img" aria-label={`Protein ${g(total.protein_g)}, carbs ${g(total.carbs_g)}, fat ${g(total.fat_g)}`} className="mt-3 flex h-4 overflow-hidden rounded-full bg-secondary">
          {parts.map((p) => <span key={p.name} style={{ width: `${(p.kcal / base) * 100}%`, background: p.fill }} />)}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {parts.map((p) => <li key={p.name} className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full" style={{ background: p.fill }} />{p.name} {g(p.name === 'Protein' ? total.protein_g : p.name === 'Carbs' ? total.carbs_g : total.fat_g)}</li>)}
        </ul>
      </section>

      <div className="mt-4 grid grid-cols-2 gap-3">
        {MEALS.map((m) => {
          const mine = rows.filter((r) => r.meal === m.id).reduce((s, r) => (r.foods ? add(s, nutrientsOf(r.foods, Number(r.grams))) : s), ZERO)
          const I = MEAL_ICON[m.id]
          return (
            <button key={m.id} type="button" aria-pressed={meal === m.id} onClick={() => setMeal(m.id)} className={`tile flex min-h-32 flex-col justify-between rounded-[var(--radius-lg)] p-4 text-left ${MEAL_TONE[m.id]} ${meal === m.id ? 'ring-2 ring-foreground' : ''}`}>
              <span className="flex items-center gap-2 text-base font-bold"><I size={20} aria-hidden="true" />{m.label}</span>
              <span>
                <span className="amount block text-3xl font-black leading-none tabular-nums">{kc(mine.kcal)}<span className="ml-1 text-base font-semibold">kcal</span></span>
                <span className="mt-1 block text-sm">Carbs {g(mine.carbs_g)}</span>
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-4">
        <ListCard title={MEALS.find((m) => m.id === meal)!.label} empty={items.length === 0 ? 'Nothing logged yet. Tap + to add food.' : undefined}>
          {items.map((r) => (
            <CompactRow
              key={r.id}
              title={r.foods?.name ?? 'Food'}
              meta={`${Number(r.grams)} g`}
              swipe={{ label: 'Remove', side: 'right', danger: true, instant: true, onAction: () => remove.mutate(r.id) }}
              value={<span className="text-sm font-semibold tabular-nums">{r.foods ? Math.round(nutrientsOf(r.foods, Number(r.grams)).kcal) : 0} kcal</span>}
            />
          ))}
        </ListCard>
      </div>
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

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <FilterTabs label="Period" value={view} onChange={setView} tabs={[{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]} />
        {view !== 'day' && <DateNav
          unit={view}
          label={rangeLabel(view, range)}
          onPrev={() => step(-1)}
          onNext={() => step(1)}
          canPrev={range.from > limit}
          canNext={range.to < today}
          pick={{ value: day, max: today, min: limit, onPick: (d) => d && setDay(d) }}
        />}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="min-w-0">
          {view === 'day' ? <DayView day={day} today={today} target={target} onPick={setDay} /> : <Summary range={range} view={view} target={target} onOpenDay={(d) => { setDay(d); setView('day') }} />}
        </div>
        <div className="lg:sticky lg:top-6"><TargetCard target={target} missing={t.data?.missing ?? []} loading={t.isPending} /></div>
      </div>

      <AddFoodSheet open={adding} onClose={() => setAdding(false)} day={day} />
    </>
  )
}
