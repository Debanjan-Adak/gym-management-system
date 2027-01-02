import { Plus, X } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PageHead } from '@/components/kit/PageHead'
import { CalendarButton } from '@/components/shared/CalendarButton'
import { DayStrip } from '@/components/shared/DayStrip'
import { stripDays } from '@/components/shared/day-strip'
import { CompactRow, ListCard } from '@/components/shared/ListCard'
import { Sheet } from '@/components/shared/Sheet'
import { UnderlineTabs } from '@/components/shared/UnderlineTabs'
import { AddFoodSheet } from './AddFoodSheet'
import { Averages, CaloriesLeft, Macros } from './Calories'
import { DayRing } from './DayRing'
import { kc, shift } from './days'
import { MEAL_ICON } from './meal-icons'
import { MealTile } from './Tiles'
import { WeightTab } from './WeightTab'
import { useUserId } from '../member/api'
import {
  add, MEALS, nutrientsOf, useDayLog, useLogActions, useMyTarget, useRangeLog, ZERO,
  type Meal, type Nutrients, type Target,
} from './nutrition-api'
import { btn } from '@/components/shared/styles'

const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const TABS = [{ id: 'food', label: 'Food' }, { id: 'progress', label: 'Progress' }] as const
type Tab = (typeof TABS)[number]['id']

/** How far back a day can be picked. */
const firstDay = (today: string) => shift(today, -400)

/** Breakfast to snacks; none is a macro's colour. */
const MEAL_TONES = ['orange', 'blue', 'brown', 'ink'] as const

/** One day: the date, calories left, the add button and the meals. Tap a meal for its foods (an empty one adds), or its + to add.
 *  Remove a food with its button, or swipe it right. */
function DayView({ day, today, target, missing, loading, onAdd, onPick }: {
  day: string; today: string; onPick: (d: string) => void; target: Target | null; missing: string[]; loading: boolean; onAdd: (m: Meal | null) => void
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
  // One request for the seven days on screen. The chosen day is taken from its own log, so a removal shows at once.
  const days = stripDays(day, today, firstDay(today))
  const range = useRangeLog(days[0], days[days.length - 1])
  const byDay = new Map<string, Nutrients>()
  for (const r of range.data ?? []) if (r.foods) byDay.set(r.eaten_on, add(byDay.get(r.eaten_on) ?? ZERO, nutrientsOf(r.foods, Number(r.grams))))
  const ring = (d: string) => {
    // Still loading or failed: the plain circle, and nothing said about a day we do not know.
    const n = d === day && log.data ? (log.data.some((r) => r.foods) ? total : null) : range.data ? byDay.get(d) ?? null : undefined
    if (n === undefined) return undefined
    if (n === null) return { words: 'nothing logged' }
    return {
      words: `${kc(n.kcal)} kcal, protein ${kc(n.protein_g)} g, carbs ${kc(n.carbs_g)} g, fat ${kc(n.fat_g)} g`,
      mark: n.protein_g + n.carbs_g + n.fat_g > 0 ? <DayRing eaten={n} /> : undefined,
    }
  }
  const removeFailed = remove.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t remove. Try again.</p>
  const current = byMeal.find((m) => m.id === sheet.meal)!

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
      <div className="flex min-w-0 flex-col gap-6">
        <DayStrip day={day} today={today} onPick={onPick} min={firstDay(today)} ring={ring} />
        {log.isLoadingError ? (
          <section aria-label="Calories" className="flex flex-col items-start gap-2">
            <p role="alert" className="text-base">Couldn’t load. Try again.</p>
            <button type="button" onClick={() => log.refetch()} className={btn('secondary', 'lg')}>Try again</button>
          </section>
        ) : (
          <CaloriesLeft key={day} eaten={total} target={target} missing={missing} targetLoading={loading} loading={busy} />
        )}
        <button type="button" aria-haspopup="dialog" onClick={() => onAdd(null)} className={btn('primary', 'cta', 'w-full')}><Plus size={20} weight="bold" aria-hidden="true" />Add food</button>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        {!log.isLoadingError && (
          <section aria-label="Meals" className="flex flex-col gap-2">
            <h2 className="text-lg font-extrabold leading-6">Meals</h2>
            <div className="grid grid-cols-2 gap-2">
              {byMeal.map((m, i) => (
                busy ? <div key={m.id} role="status" aria-label={`Loading ${m.label}`} className="skeleton h-36 rounded-[var(--radius-lg)]" />
                  : <MealTile key={`${day}${m.id}`} tone={MEAL_TONES[i]} label={m.label} Icon={MEAL_ICON[m.id]} kcal={Math.round(m.n.kcal)} empty={m.items.length === 0}
                      onOpen={() => (m.items.length ? setSheet({ meal: m.id, open: true }) : onAdd(m.id))} onAdd={() => onAdd(m.id)} />
              ))}
            </div>
          </section>
        )}
        {!sheet.open && removeFailed}
        {target && <p className="text-base text-muted-foreground">Estimates, not medical advice.</p>}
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
        calendar={<CalendarButton label="Pick another day" value={day} min={firstDay(today)} max={today} onPick={setDay} />}
        tabs={<UnderlineTabs label="Nutrition" value={tab} tabs={[...TABS]} onChange={(id) => setParams(id === 'food' ? {} : { tab: id })} />}
      />

      {tab === 'food' && <DayView day={day} today={today} onPick={setDay} target={target} missing={t.data?.missing ?? []} loading={t.isPending} onAdd={(m) => { setPreset(m); setAdding(true) }} />}
      {tab === 'progress' && (
        <div className="flex flex-col gap-6">
          <Averages day={day} today={today} week={stripDays(day, today, firstDay(today))} />
          {t.isPending && <div role="status" aria-label="Loading daily targets" className="skeleton h-20 rounded-[var(--radius-md)]" />}
          {target && (
            <section aria-label="Daily targets" className="flex flex-col gap-2">
              <h2 className="text-lg font-extrabold leading-6">Daily targets</h2>
              <Macros grams={target} />
            </section>
          )}
          <WeightTab userId={userId} />
        </div>
      )}

      <AddFoodSheet open={adding} onClose={() => setAdding(false)} day={day} preset={preset} />
    </div>
  )
}
