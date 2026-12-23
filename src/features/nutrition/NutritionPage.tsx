import { Plus, X, ForkKnife } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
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
  const data = days.map((x) => ({ label: fmt(x.d, view === 'week' ? { weekday: 'short' } : { day: 'numeric' }), value: x.n ? Math.round(x.n.kcal) : null }))
  const note = logged.length === 0 ? 'Nothing logged' : target ? `Target ${kc(target.kcal)}` : `${logged.length} days logged`

  return (
    <section aria-label="Calories each day" className="flex flex-col gap-2">
      <FilterTabs label="Period" value={view} onChange={setView} tabs={[{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]} />
      <Block size="wide" icon={ForkKnife} label={view === 'week' ? 'Week average' : 'Month average'} figure={logged.length ? kc(average) : '–'} unit="kcal" note={note} loading={log.isPending}
        visual={<PillBars caption="Calories each day" format={kc} data={data} highlight={days.findIndex((x) => x.d === day && x.n)} />} />
    </section>
  )
}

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

/** One day: calories against target, the three macros, then the meals in one list (tap one for its foods, + to add).
 *  Remove a food with its button, or swipe it right. */
function DayView({ day, isToday, target, loading, onAdd }: {
  day: string; isToday: boolean; target: Target | null; loading: boolean; onAdd: (m: Meal) => void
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
          label={isToday ? 'Calories today' : 'Calories'}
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
  const tab: Tab = TABS.find((x) => x.id === params.get('tab'))?.id ?? 'today'
  const [day, setDay] = useState(today)
  const [adding, setAdding] = useState(false)
  const [preset, setPreset] = useState<Meal | null>(null)
  const t = useMyTarget(userId)
  const target = t.data?.target ?? null
  const shown = tab === 'history' ? day : today
  const dayView = (
    <DayView key={shown} day={shown} isToday={tab === 'today'} target={target} loading={t.isPending} onAdd={(m) => { setPreset(m); setAdding(true) }} />
  )

  return (
    <div className="max-lg:[&>header>div:first-child]:pr-[var(--bell-room,3.5rem)]">
      <PageHead
        title="Nutrition"
        actions={tab === 'today' ? [{ label: 'Add food', Icon: Plus, onClick: () => { setPreset(null); setAdding(true) } }] : []}
        tabs={<UnderlineTabs label="Nutrition" value={tab} tabs={[...TABS]} onChange={(id) => setParams(id === 'today' ? {} : { tab: id })} />}
      />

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
          <div className="mt-6"><Summary day={day} target={target} /></div>
        </>
      )}
      {tab === 'progress' && <WeightTab userId={userId} />}

      <AddFoodSheet open={adding} onClose={() => setAdding(false)} day={shown} preset={preset} />
    </div>
  )
}
