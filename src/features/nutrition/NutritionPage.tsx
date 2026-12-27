import { Avocado, Egg, Grains, Plus, X } from '@phosphor-icons/react'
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
import { Averages, CaloriesLeft } from './Calories'
import { kc, shift } from './days'
import { MEAL_ICON } from './meal-icons'
import { MacroTile, MealTile } from './Tiles'
import { WeightTab } from './WeightTab'
import { useUserId } from '../member/api'
import {
  add, MEALS, nutrientsOf, useDayLog, useLogActions, useMyTarget, useRangeLog, ZERO,
  type Meal, type Target,
} from './nutrition-api'
import { btn } from '@/components/shared/styles'

const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
const TABS = [{ id: 'food', label: 'Food' }, { id: 'progress', label: 'Progress' }] as const
type Tab = (typeof TABS)[number]['id']

/** How far back a day can be picked. */
const firstDay = (today: string) => shift(today, -400)

/** Breakfast to snacks; none is a macro's colour. */
const MEAL_TONES = ['orange', 'blue', 'brown', 'ink'] as const

/** One day: the date, calories left, the three macros, the add button, the meals (tap one for its foods, + to add),
 *  then the week and month. Remove a food with its button, or swipe it right. */
function DayView({ day, today, target, loading, onAdd, onPick }: {
  day: string; today: string; onPick: (d: string) => void; target: Target | null; loading: boolean; onAdd: (m: Meal | null) => void
}) {
  const shown = stripDays(day, today, firstDay(today))
  const range = useRangeLog(shown[0], shown[shown.length - 1])
  const logged = new Set((range.data ?? []).filter((r) => r.foods).map((r) => r.eaten_on))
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
  const macros = [
    { label: 'Protein', Icon: Egg, tone: 'lilac' as const, eaten: total.protein_g, goal: target?.protein_g },
    { label: 'Carbs', Icon: Grains, tone: 'pink' as const, eaten: total.carbs_g, goal: target?.carbs_g },
    { label: 'Fat', Icon: Avocado, tone: 'yellow' as const, eaten: total.fat_g, goal: target?.fat_g },
  ]
  // One number size across the strip.
  const longest = (all: string[]) => all.reduce((a, b) => (b.length > a.length ? b : a))
  const fit = longest(macros.map((m) => String(Math.round(m.eaten))))
  const mealFit = longest(['000', ...byMeal.map((m) => kc(m.n.kcal))])
  const removeFailed = remove.isError && <p role="alert" className="text-base text-[var(--danger)]">Couldn’t remove. Try again.</p>
  const current = byMeal.find((m) => m.id === sheet.meal)!

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        <DayStrip day={day} today={today} onPick={onPick} min={firstDay(today)} marked={logged} markedLabel="food logged" />
        {log.isError ? (
          <section aria-label="Calories" className="flex flex-col items-start gap-2">
            <p role="alert" className="text-base">Couldn’t load. Try again.</p>
            <button type="button" onClick={() => log.refetch()} className={btn('secondary', 'lg')}>Try again</button>
          </section>
        ) : (
          <>
            <CaloriesLeft key={day} eaten={total} target={target} targetLoading={loading} loading={busy} />
            <div className="grid grid-cols-3 gap-2">
              {macros.map(({ label, tone, Icon, eaten, goal }) => (
                busy ? <div key={label} className="skeleton h-36 rounded-[var(--radius-lg)]" />
                  : <MacroTile key={`${day}${label}`} label={label} tone={tone} Icon={Icon} eaten={eaten} goal={goal} fit={fit} />
              ))}
            </div>
          </>
        )}
        <button type="button" aria-haspopup="dialog" onClick={() => onAdd(null)} className={btn('primary', 'cta', 'w-full')}><Plus size={20} weight="bold" aria-hidden="true" />Add food</button>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {!log.isError && (
          <section aria-label="Meals">
            <h2 className="flex min-h-12 items-center text-lg font-extrabold leading-6">Meals</h2>
            <div className="grid grid-cols-2 gap-[var(--tile-gap)]">
              {byMeal.map((m, i) => (
                busy ? <div key={m.id} role="status" aria-label={`Loading ${m.label}`} className="skeleton h-40 rounded-[var(--radius-lg)]" />
                  : <MealTile key={`${day}${m.id}`} tone={MEAL_TONES[i]} label={m.label} Icon={MEAL_ICON[m.id]} kcal={Math.round(m.n.kcal)} fit={mealFit}
                      onOpen={() => setSheet({ meal: m.id, open: true })} onAdd={() => onAdd(m.id)} />
              ))}
            </div>
          </section>
        )}
        {!sheet.open && removeFailed}
        <Averages day={day} week={shown} />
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
        calendar={tab === 'food' ? <CalendarButton label="Pick another day" value={day} min={firstDay(today)} max={today} onPick={setDay} /> : undefined}
        tabs={<UnderlineTabs label="Nutrition" value={tab} tabs={[...TABS]} onChange={(id) => setParams(id === 'food' ? {} : { tab: id })} />}
      />

      {tab === 'food' && <DayView day={day} today={today} onPick={setDay} target={target} loading={t.isPending} onAdd={(m) => { setPreset(m); setAdding(true) }} />}
      {tab === 'progress' && <WeightTab userId={userId} />}

      <AddFoodSheet open={adding} onClose={() => setAdding(false)} day={day} preset={preset} />
    </div>
  )
}
