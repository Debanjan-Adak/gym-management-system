import { Fire, Plus, X } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { chartGrid, chartTick, chartTooltip } from '@/components/shared/chartStyle'
import { DateInput } from '@/components/shared/DateInput'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { CompactRow, ListCard } from '@/components/shared/ListCard'
import { AddAction } from '@/components/shared/ListToolbar'
import { DotText } from '@/components/shared/Figure'
import { Sheet } from '@/components/shared/Sheet'
import { Block } from '@/components/shared/Skeleton'
import { StatTile, TILE_LOADING, TONE } from '@/components/shared/StatTile'
import { UnderlineTabs } from '@/components/shared/UnderlineTabs'
import { useMeasurements } from '../progress/progress-api'
import { AddFoodSheet } from './AddFoodSheet'
import { WeightTab } from './WeightTab'
import { useUserId } from '../member/api'
import {
  add, MEALS, nutrientsOf, useDayLog, useLogActions, useMyTarget, useRangeLog, ZERO,
  type Meal, type Target,
} from './nutrition-api'
import { btn } from '@/components/shared/styles'

const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
const kc = (n: number) => Math.round(n).toLocaleString('en-IN')
type View = 'week' | 'month'
const TABS = [{ id: 'today', label: 'Today' }, { id: 'history', label: 'History' }, { id: 'progress', label: 'Progress' }] as const
type Tab = (typeof TABS)[number]['id']

/** The Monday-to-Sunday week, or the calendar month, that holds the day. */
function rangeOf(view: View, day: string) {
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

/** Calories for each day of the week or month around the chosen day, with the average of the logged days. */
function Summary({ day, target }: { day: string; target: Target | null }) {
  const [view, setView] = useState<View>('week')
  const range = rangeOf(view, day)
  const log = useRangeLog(range.from, range.to)
  const days = useMemo(() => {
    const by = new Map<string, ReturnType<typeof add>>()
    for (const r of log.data ?? []) if (r.foods) by.set(r.eaten_on, add(by.get(r.eaten_on) ?? ZERO, nutrientsOf(r.foods, Number(r.grams))))
    const out: { d: string; n: ReturnType<typeof add> | null }[] = []
    for (let d = range.from; d <= range.to; d = shift(d, 1)) out.push({ d, n: by.get(d) ?? null })
    return out
  }, [log.data, range.from, range.to])
  const logged = days.filter((x) => x.n)
  const average = logged.length ? logged.reduce((t, x) => t + x.n!.kcal, 0) / logged.length : 0
  const data = days.map((x) => ({ d: x.d, label: fmt(x.d, view === 'week' ? { weekday: 'short' } : { day: 'numeric' }), kcal: x.n ? Math.round(x.n.kcal) : 0 }))

  return (
    <section aria-label="Calories each day" className="rounded-[var(--radius-lg)] border bg-card p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-lg font-extrabold"><Fire size={20} aria-hidden="true" />Calories each day</h2>
        <FilterTabs label="Period" value={view} onChange={setView} tabs={[{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]} />
      </div>
      {log.isPending ? <Block className="h-56 rounded-[var(--radius-md)]" /> : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} barCategoryGap="12%">
              <CartesianGrid {...chartGrid} />
              <XAxis dataKey="label" tick={chartTick} axisLine={false} tickLine={false} interval={view === 'month' ? 2 : 0} />
              <YAxis tick={chartTick} axisLine={false} tickLine={false} width={48} />
              <Tooltip {...chartTooltip} cursor={{ fill: 'var(--surface-2)' }} formatter={(v) => [`${kc(Number(v))} kcal`, 'Eaten']} labelFormatter={(_, p) => (p?.[0] ? fmt(p[0].payload.d, { weekday: 'long', day: 'numeric', month: 'short' }) : '')} />
              {target && <ReferenceLine y={target.kcal} stroke="var(--text-muted)" strokeDasharray="4 4" label={{ value: 'Target', fill: 'var(--text-muted)', fontSize: 12, position: 'insideTopRight' }} />}
              <Bar dataKey="kcal" fill="var(--success)" radius={999} maxBarSize={32} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      {!log.isPending && (
        <p className="mt-2 text-base text-muted-foreground">
          {logged.length === 0 ? `Nothing logged in this ${view}.` : `Average ${kc(average)} kcal, ${logged.length} of ${days.length} days logged`}
        </p>
      )}
    </section>
  )
}

/** One tile colour per meal. */
const MEAL_TILE: Record<Meal, string> = { BREAKFAST: TONE.refOrange, LUNCH: TONE.refLilac, DINNER: TONE.refPink, SNACK: TONE.refYellow }
const LETTERS = 'SMTWTFS'

/** Seven round days, Sunday to Saturday, around the chosen one. Days to come cannot be picked. */
function WeekStrip({ day, today, onPick }: { day: string; today: string; onPick: (d: string) => void }) {
  const start = shift(day, -new Date(`${day}T00:00:00Z`).getUTCDay())
  return (
    <div role="group" aria-label="Pick a day" className="grid grid-cols-7">
      {Array.from({ length: 7 }, (_, i) => {
        const d = shift(start, i)
        const on = d === day
        const future = d > today
        return (
          <button key={d} type="button" disabled={future} aria-pressed={on} aria-label={fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => onPick(d)}
            className="flex min-h-11 flex-col items-center gap-2 disabled:text-[var(--text-faint)]">
            <span className="text-base font-semibold" aria-hidden="true">{LETTERS[i]}</span>
            <span aria-hidden="true" className={`grid size-11 place-items-center rounded-full text-base font-bold tabular-nums ${on ? 'bg-foreground text-background' : d === today ? 'ring-2 ring-inset ring-foreground' : 'bg-[var(--surface-2)]'}`}>{Number(d.slice(8))}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Protein against target and the latest weight, side by side with one number size. Weight opens the Progress tab. */
function TodayTiles({ protein, target, busy }: { protein: number; target: Target | null; busy: boolean }) {
  const userId = useUserId()
  const measurements = useMeasurements(userId)
  const weight = measurements.data?.filter((r) => r.weight_kg != null).at(-1)?.weight_kg
  const eaten = String(Math.round(protein))
  const kg = weight == null ? '–' : String(Number(weight))
  const fit = kg.length > eaten.length ? kg : eaten
  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      <StatTile label="Protein" value={eaten} fit={fit} loading={busy} note={target ? `of ${Math.round(target.protein_g)} g` : 'grams today'} />
      <StatTile label="Weight" value={kg} fit={fit} loading={measurements.isPending} to="?tab=progress"
        note={measurements.isError ? 'Couldn’t load' : weight == null ? 'Add your weight' : 'kg now'} />
    </div>
  )
}

/** One day: calories against target, then a soft card per meal (tap it for its foods, + to add). Today also shows
 *  protein, weight and, behind one disclosure, the other macros. Remove a food with its button, or swipe it right. */
function DayView({ day, isToday, target, missing, loading, onAdd }: {
  day: string; isToday: boolean; target: Target | null; missing: string[]; loading: boolean; onAdd: (m: Meal) => void
}) {
  const log = useDayLog(day)
  const { remove } = useLogActions(day)
  const [sheet, setSheet] = useState<{ meal: Meal; open: boolean }>({ meal: 'BREAKFAST', open: false })
  const rows = log.data ?? []
  const busy = loading || log.isPending
  const total = rows.reduce((t, r) => (r.foods ? add(t, nutrientsOf(r.foods, Number(r.grams))) : t), ZERO)
  const byMeal = MEALS.map((m) => {
    const items = rows.filter((r) => r.meal === m.id)
    return { ...m, items, n: items.reduce((t, r) => (r.foods ? add(t, nutrientsOf(r.foods, Number(r.grams))) : t), ZERO) }
  })
  const left = (target?.kcal ?? 0) - total.kcal
  const goal = target?.goal === 'lose' ? 'to lose fat' : target?.goal === 'gain' ? 'to build muscle' : 'to hold your weight'
  const removeFailed = remove.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t remove that food, so it’s back. Try again.</p>
  const current = byMeal.find((m) => m.id === sheet.meal)!

  if (log.isError) {
    return (
      <section aria-label="Calories" className="flex flex-col items-start gap-2">
        <p role="alert" className="text-base">Couldn’t load this day.</p>
        <button type="button" onClick={() => log.refetch()} className={btn('secondary', 'lg')}>Try again</button>
      </section>
    )
  }

  return (
    <>
      <section aria-label="Calories">
        <StatTile
          label={isToday ? 'Calories today' : 'Calories'}
          value={String(Math.round(total.kcal))}
          loading={busy}
          aside={<Fire size={20} aria-hidden="true" />}
          note={target ? `of ${kc(target.kcal)} kcal, ${kc(Math.abs(left))} ${left >= 0 ? 'left' : 'over'}` : 'kcal eaten'}
          className={`tile-hero ${TONE.refBlue}`}
        />
        {!target && !loading && (
          <Link to="/member/profile" className="mt-2 inline-flex min-h-11 items-center text-base font-semibold underline">Add your {missing.join(', ') || 'details'} for a daily target</Link>
        )}
      </section>

      {isToday && <TodayTiles protein={total.protein_g} target={target} busy={busy} />}

      <ul aria-label="Meals" className="mt-4 grid grid-cols-2 gap-2">
        {byMeal.map((m) => (
          <li key={m.id} className={`relative flex min-h-36 flex-col rounded-[var(--radius-lg)] p-4 ${MEAL_TILE[m.id]} ${busy ? TILE_LOADING : ''}`}>
            <button type="button" onClick={() => setSheet({ meal: m.id, open: true })} aria-label={`${m.label}, ${Math.round(m.n.kcal)} kcal. Show foods`} className="absolute inset-0 rounded-[var(--radius-lg)]" />
            <p className="pointer-events-none text-base font-extrabold">{m.label}</p>
            <p className="dot-num pointer-events-none mt-2 text-4xl"><DotText value={busy ? '–' : `${Math.round(m.n.kcal)} kcal`} /></p>
            <div className="mt-auto flex items-center justify-between gap-2 pt-2">
              <p className="pointer-events-none text-base font-semibold tabular-nums">{busy ? '–' : Math.round(m.n.protein_g)} g protein</p>
              <button type="button" aria-label={`Add food to ${m.label}`} onClick={() => onAdd(m.id)} className="relative grid size-11 shrink-0 place-items-center rounded-full bg-[var(--occ-fg)] text-[var(--status-fg)]">
                <Plus size={20} weight="bold" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {!busy && rows.length === 0 && <p className="mt-4 text-base text-muted-foreground">Nothing logged. Tap + on a meal.</p>}
      {!sheet.open && removeFailed && <div className="mt-4">{removeFailed}</div>}

      {isToday && target && (
        <details className="mt-6 rounded-[var(--radius-lg)] border bg-card">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-base font-semibold">Carbs and fat</summary>
          <dl className="grid grid-cols-2 gap-4 px-4 pb-4 text-base tabular-nums">
            <div><dt className="text-muted-foreground">Carbs</dt><dd className="font-semibold">{Math.round(total.carbs_g)} / {Math.round(target.carbs_g)} g</dd></div>
            <div><dt className="text-muted-foreground">Fat</dt><dd className="font-semibold">{Math.round(total.fat_g)} / {Math.round(target.fat_g)} g</dd></div>
          </dl>
          <p className="px-4 pb-4 text-base text-muted-foreground">An estimate {goal}, from your height, weight, age and activity. Not medical advice.</p>
        </details>
      )}

      <Sheet
        open={sheet.open}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
        title={current.label}
        footer={<button type="button" onClick={() => { setSheet((s) => ({ ...s, open: false })); onAdd(current.id) }} className={btn('primary', 'cta', 'w-full')}><Plus size={20} weight="bold" aria-hidden="true" />Add food to {current.label}</button>}
      >
        <div className="flex flex-col gap-4">
          {sheet.open && removeFailed}
          <ListCard pageSize={0} empty={current.items.length === 0 ? `Nothing logged for ${current.label}.` : undefined}>
            {current.items.map((r) => (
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
        </div>
      </Sheet>
    </>
  )
}

export default function NutritionPage() {
  const today = istToday()
  const userId = useUserId()
  const [params, setParams] = useSearchParams()
  const tab: Tab = TABS.find((x) => x.id === params.get('tab'))?.id ?? 'today'
  const [day, setDay] = useState(today)
  const [adding, setAdding] = useState(false)
  const [preset, setPreset] = useState<Meal | null>(null)
  const t = useMyTarget(userId)
  const target = t.data?.target ?? null
  const shown = tab === 'history' ? day : today
  const dayView = (
    <DayView key={shown} day={shown} isToday={tab === 'today'} target={target} missing={t.data?.missing ?? []} loading={t.isPending} onAdd={(m) => { setPreset(m); setAdding(true) }} />
  )

  return (
    <>
      <div className="mb-4 flex min-h-11 items-center justify-between gap-2">
        <h1 className="text-4xl font-black">Nutrition</h1>
        {tab === 'today' && <AddAction label="Add food" onClick={() => { setPreset(null); setAdding(true) }} />}
      </div>
      <UnderlineTabs label="Nutrition" className="mb-4" value={tab} tabs={[...TABS]} onChange={(id) => setParams(id === 'today' ? {} : { tab: id })} />

      {tab === 'today' && dayView}
      {tab === 'history' && (
        <>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold">{day === today ? 'Today' : fmt(day, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</h2>
            <DateInput aria-label="Day" value={day} max={today} min={shift(today, -400)} onChange={(e) => e.target.value && setDay(e.target.value)}
              className="size-11 shrink-0 !justify-center !gap-0 rounded-full border [&>span]:hidden" />
          </div>
          <div className="mb-4 mt-2"><WeekStrip day={day} today={today} onPick={setDay} /></div>
          {dayView}
          <div className="mt-8"><Summary day={day} target={target} /></div>
        </>
      )}
      {tab === 'progress' && <WeightTab userId={userId} />}

      <AddFoodSheet open={adding} onClose={() => setAdding(false)} day={shown} preset={preset} />
    </>
  )
}
