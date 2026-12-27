import { Plus, X, ForkKnife, CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import { PillBars } from '@/components/kit/PillBars'
import { Ring } from '@/components/kit/Ring'
import { RoundButton } from '@/components/kit/RoundButton'
import { RowGroup, Row } from '@/components/kit/RowGroup'
import { DateInput } from '@/components/shared/DateInput'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { CompactRow, ListCard } from '@/components/shared/ListCard'
import { Sheet } from '@/components/shared/Sheet'
import { UnderlineTabs } from '@/components/shared/UnderlineTabs'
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
const TABS = [{ id: 'food', label: 'Food' }, { id: 'progress', label: 'Progress' }] as const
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

/** Calories around the chosen day, with the average of the logged days: a bar for each day of the week, or for each seven days of
 *  the month (31 bars are too thin to read or tap on a phone). */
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
  const size = view === 'week' ? 1 : 7
  const data = Array.from({ length: Math.ceil(days.length / size) }, (_, i) => {
    const part = days.slice(i * size, (i + 1) * size)
    const eaten = part.flatMap((x) => (x.n ? [x.n.kcal] : []))
    const a = part[0].d
    return {
      label: view === 'week' ? fmt(a, { weekday: 'short' }) : fmt(a, i ? { day: 'numeric' } : { day: 'numeric', month: 'short' }),
      value: eaten.length ? Math.round(eaten.reduce((t, k) => t + k, 0) / eaten.length) : null,
    }
  })
  const at = Math.floor(days.findIndex((x) => x.d === day) / size)
  const note = logged.length === 0 ? 'Nothing logged' : target ? `Target ${kc(target.kcal)}` : `${logged.length} days logged`

  return (
    <section aria-label="Calories over time" className="flex flex-col gap-2">
      <FilterTabs label="Period" value={view} onChange={setView} tabs={[{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]} />
      <Block size="wide" icon={ForkKnife} label={view === 'week' ? 'Week average' : 'Month average'} figure={logged.length ? kc(average) : '–'} unit="kcal" note={note} loading={log.isPending}
        visual={<PillBars caption={view === 'week' ? 'Calories each day' : 'Average calories a day, for the seven days from each date'} format={kc} data={data} highlight={data[at]?.value == null ? -1 : at} />} />
    </section>
  )
}

/** How far back a day can be picked. */
const firstDay = (today: string) => shift(today, -400)

/** The chosen day in words. */
const dayName = (d: string, today: string) =>
  d === today ? 'Today' : d === shift(today, -1) ? 'Yesterday' : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')

/** The chosen day in words with the week arrows, over seven day cards, Monday to Sunday.
 *  A dot marks a day with food logged. Days to come cannot be picked. */
function WeekStrip({ day, today, onPick }: { day: string; today: string; onPick: (d: string) => void }) {
  const { from, to } = rangeOf('week', day)
  const log = useRangeLog(from, to)
  const logged = new Set((log.data ?? []).filter((r) => r.foods).map((r) => r.eaten_on))
  const min = firstDay(today)
  // Another week keeps the weekday, never past today.
  const go = (d: string) => onPick(d > today ? today : d < min ? min : d)
  return (
    <div className="flex flex-col gap-2 lg:max-w-xl">
      <div className="flex items-center gap-1">
        <h2 aria-live="polite" className="min-w-0 flex-1 truncate text-base font-extrabold">{dayName(day, today)}</h2>
        {day !== today && <button type="button" onClick={() => onPick(today)} className={btn('secondary', 'sm')}>Today</button>}
        <button type="button" aria-label="Previous week" disabled={from <= min} onClick={() => go(shift(day, -7))} className={btn('secondary', 'icon')}><CaretLeft weight="bold" aria-hidden="true" /></button>
        <button type="button" aria-label="Next week" disabled={to >= today} onClick={() => go(shift(day, 7))} className={btn('secondary', 'icon')}><CaretRight weight="bold" aria-hidden="true" /></button>
      </div>
      <div role="group" aria-label="Pick a day" className="grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, i) => {
          const d = shift(from, i)
          const on = d === day
          return (
            <button key={d} type="button" disabled={d > today} aria-pressed={on} aria-current={d === today ? 'date' : undefined}
              aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${logged.has(d) ? ', food logged' : ''}`} onClick={() => onPick(d)}
              className={`flex h-20 min-w-0 flex-col items-center justify-center gap-1 rounded-[var(--radius-md)] text-base leading-5 disabled:opacity-40 ${on ? 'bg-accent text-accent-foreground' : `bg-[var(--surface-2)] ${d === today ? 'ring-2 ring-inset ring-accent' : ''}`}`}>
              <span aria-hidden="true">{fmt(d, { weekday: 'short' })}</span>
              <span aria-hidden="true" className="font-bold tabular-nums">{Number(d.slice(8))}</span>
              <span aria-hidden="true" className={`size-2 rounded-full bg-current ${logged.has(d) ? '' : 'invisible'}`} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** One day: calories against target, the three macros, then the meals in one list (tap one for its foods, + to add).
 *  Remove a food with its button, or swipe it right. */
function DayView({ day, today, target, loading, onAdd, onPick }: {
  day: string; today: string; onPick: (d: string) => void; target: Target | null; loading: boolean; onAdd: (m: Meal | null) => void
}) {
  const log = useDayLog(day)
  const { remove } = useLogActions(day)
  const [sheet, setSheet] = useState<{ meal: Meal; open: boolean }>({ meal: 'BREAKFAST', open: false })
  // A failed remove belongs to the day it happened on.
  const { reset } = remove
  useEffect(() => reset(), [day, reset])
  const rows = log.data ?? []
  const busy = loading || log.isPending
  const total = rows.reduce((t, r) => (r.foods ? add(t, nutrientsOf(r.foods, Number(r.grams))) : t), ZERO)
  const byMeal = MEALS.map((m) => {
    const items = rows.filter((r) => r.meal === m.id)
    return { ...m, items, n: items.reduce((t, r) => (r.foods ? add(t, nutrientsOf(r.foods, Number(r.grams))) : t), ZERO) }
  })
  const left = (target?.kcal ?? 0) - total.kcal
  const macros = [
    { label: 'Protein', tone: 'lilac' as const, eaten: total.protein_g, goal: target?.protein_g },
    { label: 'Carbs', tone: 'pink' as const, eaten: total.carbs_g, goal: target?.carbs_g },
    { label: 'Fat', tone: 'yellow' as const, eaten: total.fat_g, goal: target?.fat_g },
  ]
  // One number size across the strip.
  const fit = macros.map((m) => String(Math.round(m.eaten))).reduce((a, b) => (b.length > a.length ? b : a))
  const removeFailed = remove.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t remove. Try again.</p>
  const current = byMeal.find((m) => m.id === sheet.meal)!

  if (log.isError) {
    return (
      <section aria-label="Calories" className="flex flex-col items-start gap-2">
        <p role="alert" className="text-base">Couldn’t load. Try again.</p>
        <button type="button" onClick={() => log.refetch()} className={btn('secondary', 'lg')}>Try again</button>
      </section>
    )
  }

  return (
    <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
      <div>
      <div className="grid grid-cols-3 gap-2">
        <Block
          tone="orange"
          size="hero"
          icon={ForkKnife}
          label={day === today ? 'Calories today' : 'Calories'}
          figure={kc(total.kcal)}
          unit="kcal"
          loading={busy}
          to={!target && !loading ? '/member/profile' : undefined}
          note={target ? `${kc(Math.abs(left))} ${left >= 0 ? 'left' : 'over'} of ${kc(target.kcal)}` : loading ? undefined : 'Finish your health profile'}
          visual={target ? <Ring label="Calories" value={total.kcal} max={target.kcal} size="lg" /> : undefined}
        />
        {macros.map((m) => (
          <Block key={m.label} tone={m.tone} label={m.label} figure={String(Math.round(m.eaten))} fit={fit} loading={busy}
            note={m.goal != null ? `of ${Math.round(m.goal)} g` : 'grams'} />
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" aria-haspopup="dialog" onClick={() => onAdd(null)} className={btn('primary', 'cta', 'min-w-0 flex-1')}><Plus size={20} weight="bold" aria-hidden="true" />Add food</button>
        <DateInput aria-label="Pick another day" value={day} max={today} min={firstDay(today)} onChange={(e) => e.target.value && onPick(e.target.value)}
          className="size-14 shrink-0 !justify-center !gap-0 rounded-full border lg:size-12 [&>span]:hidden" />
      </div>
      {target && <p className="mt-2 text-base text-muted-foreground">Estimates, not medical advice.</p>}
      </div>

      <div>
      <RowGroup title="Meals" className="mt-2 lg:mt-0" loading={busy} skeletonRows={4}>
        {byMeal.map((m) => (
          <Row
            key={m.id}
            title={m.label}
            line={`${Math.round(m.n.kcal)} kcal`}
            onClick={() => setSheet({ meal: m.id, open: true })}
            menu={<RoundButton label={`Add food to ${m.label}`} Icon={Plus} onClick={() => onAdd(m.id)} />}
          />
        ))}
      </RowGroup>
      {!sheet.open && removeFailed && <div className="mt-4">{removeFailed}</div>}
      </div>

      <Sheet
        open={sheet.open}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
        title={current.label}
        footer={<button type="button" onClick={() => { setSheet((s) => ({ ...s, open: false })); onAdd(current.id) }} className={btn('primary', 'cta', 'w-full')}><Plus size={20} weight="bold" aria-hidden="true" />Add food to {current.label}</button>}
      >
        <div className="flex flex-col gap-4">
          {sheet.open && removeFailed}
          <ListCard pageSize={0} empty={current.items.length === 0 ? 'Nothing logged' : undefined}>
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
    </div>
  )
}

export default function NutritionPage() {
  const today = istToday()
  const userId = useUserId()
  const [params, setParams] = useSearchParams()
  const tab: Tab = params.get('tab') === 'progress' ? 'progress' : 'food'
  const [day, setDay] = useState(today)
  const [adding, setAdding] = useState(false)
  const [preset, setPreset] = useState<Meal | null>(null)
  const t = useMyTarget(userId)
  const target = t.data?.target ?? null
  return (
    <div>
      <PageHead
        title="Nutrition"
        tabs={<UnderlineTabs label="Nutrition" value={tab} tabs={[...TABS]} onChange={(id) => setParams(id === 'food' ? {} : { tab: id })} />}
      />

      {tab === 'food' && (
        <>
          <div className="mb-4"><WeekStrip day={day} today={today} onPick={setDay} /></div>
          <DayView day={day} today={today} onPick={setDay} target={target} loading={t.isPending} onAdd={(m) => { setPreset(m); setAdding(true) }} />
          <div className="mt-6"><Summary day={day} target={target} /></div>
        </>
      )}
      {tab === 'progress' && <WeightTab userId={userId} />}

      <AddFoodSheet open={adding} onClose={() => setAdding(false)} day={day} preset={preset} />
    </div>
  )
}
