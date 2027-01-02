import { ChartBar } from '@phosphor-icons/react'
import { useMemo, useState } from 'react'
import { PillBars } from '@/components/kit/PillBars'
import { Digits, DotText } from '@/components/shared/Figure'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { btn } from '@/components/shared/styles'
import { draftStarted } from '../health/health-next'
import { HealthWindow } from '../health/HealthProfile'
import { useUserId } from '../member/api'
import { BirthdayWindow } from '../member/BirthdayForm'
import { MeasureLine } from '../progress/MeasureLine'
import { dots, fmt, kc, shift } from './days'
import { MACROS } from './ring'
import { rollingAverage } from './rolling'
import { add, nutrientsOf, useRangeLog, ZERO, type Nutrients, type Target } from './nutrition-api'

/** Protein, carbs and fat in grams, three across and plain on the page. The dots are the calorie bar's key. */
export function Macros({ grams }: { grams: Pick<Nutrients, (typeof MACROS)[number]['key']> }) {
  return (
    <ul className="grid grid-cols-3 gap-2">
      {MACROS.map((m) => (
        <li key={m.key} className="flex min-w-0 flex-col gap-1">
          <span className="flex items-center gap-2 text-base leading-6"><span aria-hidden="true" className={`kit-tone-${m.tone} size-2.5 shrink-0 rounded-full bg-[var(--kit-bg)]`} />{m.name}</span>
          <span className="text-xl font-bold leading-7 tabular-nums"><Digits text={String(Math.round(grams[m.key]))} /> g</span>
        </li>
      ))}
    </ul>
  )
}

/** Calories from protein, carbs and fat in their colours, then what is left of the
 *  target as a grey track. 4, 4 and 9 kcal a gram, scaled so the three add up to the calories eaten. */
function MacroBar({ eaten, target }: { eaten: Nutrients; target: number | null }) {
  const raw = MACROS.map((m) => ({ name: m.name, tone: m.tone, kcal: eaten[m.key] * m.perGram }))
  const sum = raw.reduce((t, s) => t + s.kcal, 0)
  // All three are always drawn, the empty ones at no width, so a change can ease.
  const shown = raw.map((s) => ({ ...s, kcal: sum ? (s.kcal * eaten.kcal) / sum : 0 }))
  const whole = Math.max(target ?? 0, eaten.kcal)
  const left = target == null ? 0 : Math.max(0, target - eaten.kcal)
  const words = [...shown.filter((s) => s.kcal > 0).map((s) => `${s.name} ${kc(s.kcal)} kcal`), ...(left ? [`${kc(left)} kcal left`] : [])].join(', ') || 'Nothing logged'
  return (
    <div role="img" aria-label={`Calories: ${words}`} className="relative h-10 overflow-hidden rounded-[var(--radius-md)] bg-secondary">
      {/* Full-width strips, moved and squeezed into place: only transform changes. */}
      {shown.map((s, i) => (
        <span key={s.name} className={`kit-tone-${s.tone} absolute inset-0 origin-left bg-[var(--kit-bg)] transition-transform duration-[250ms] ease-[var(--ease-out)] motion-reduce:transition-none`}
          style={{ transform: `translateX(${(shown.slice(0, i).reduce((t, x) => t + x.kcal, 0) / whole || 0) * 100}%) scaleX(${s.kcal / whole || 0})` }} />
      ))}
    </div>
  )
}

/** The chosen day, bare on the page: what is left of the target, the bar and its key. */
export function CaloriesLeft({ eaten, target, missing, targetLoading, loading }: { eaten: Nutrients; target: Target | null; /** What the target still needs. */ missing: string[]; targetLoading: boolean; loading: boolean }) {
  const userId = useUserId()
  const [answering, setAnswering] = useState<'health' | 'birthday' | null>(null)
  if (loading) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading calories" className="flex flex-col gap-2">
        <div className="skeleton h-6 w-32 rounded-full" /><div className="skeleton h-14 w-48 rounded-[var(--radius-md)]" /><div className="skeleton h-10 rounded-[var(--radius-md)]" /><div className="skeleton h-14 rounded-[var(--radius-md)]" />
      </div>
    )
  }
  const left = (target?.kcal ?? 0) - eaten.kcal
  return (
    <section aria-label="Calories" className="flex flex-col gap-2">
      <h2 className="text-base leading-6">{!target ? 'Calories' : left >= 0 ? 'Calories left' : 'Calories over'}</h2>
      {/* The dot digits sit high in their line: pulled up and held off so the eye sees 8px above and 16px below. */}
      <div className="-mt-1 mb-2 [container-type:inline-size]">
        <p className="dot-num whitespace-nowrap" style={dots(kc(target ? Math.abs(left) : eaten.kcal), '3.5rem', '4.5rem')}><DotText value={kc(target ? Math.abs(left) : eaten.kcal)} /><span className="unit !text-2xl tracking-normal">kcal</span></p>
      </div>
      <p className="sr-only">{target ? `${kc(eaten.kcal)} of ${kc(target.kcal)} kcal eaten` : 'eaten'}</p>
      {/* Height and weight are on the health form. The birthday is kept with the member's own details. Both open here. */}
      {!target && !targetLoading && (missing.some((m) => m !== 'date of birth')
        ? <button type="button" aria-haspopup="dialog" onClick={() => setAnswering('health')} className={ASK}>{draftStarted(userId) ? 'Continue your health form' : 'Fill in your health form for a goal'}</button>
        : missing.length > 0 && <button type="button" aria-haspopup="dialog" onClick={() => setAnswering('birthday')} className={ASK}>Add your birthday for a goal</button>)}
      {answering === 'health' && <HealthWindow memberId={userId} section="body" onClose={() => setAnswering(null)} />}
      {answering === 'birthday' && <BirthdayWindow userId={userId} onClose={() => setAnswering(null)} />}
      <MacroBar eaten={eaten} target={target?.kcal ?? null} />
      <div className="mt-2"><Macros grams={eaten} /></div>
    </section>
  )
}

const ASK = 'flex min-h-11 items-center self-start text-base font-bold underline'

const METRICS = [{ id: 'kcal', label: 'Calories' }, { id: 'protein_g', label: 'Protein' }] as const
type Metric = (typeof METRICS)[number]['id']

/** The rolling 7-day average over the 30 days to the chosen day as a line, then each of the seven days in the date
 *  circles as a bar. Calories or protein. */
export function Averages({ day, today, week }: { day: string; today: string; week: string[] }) {
  const [metric, setMetric] = useState<Metric>('kcal')
  const from = shift(day, -29)
  const last = week[week.length - 1]
  // The first point looks six days further back, and the date circles can end after the chosen day.
  const back = shift(from, -6)
  const log = useRangeLog(back < week[0] ? back : week[0], last > day ? last : day)
  const daily = useMemo(() => {
    const by = new Map<string, Nutrients>()
    for (const r of log.data ?? []) if (r.foods) by.set(r.eaten_on, add(by.get(r.eaten_on) ?? ZERO, nutrientsOf(r.foods, Number(r.grams))))
    return new Map([...by].map(([d, n]) => [d, n[metric]]))
  }, [log.data, metric])
  const points = rollingAverage(daily, from, day)
  const name = METRICS.find((m) => m.id === metric)!.label
  const unit = metric === 'kcal' ? 'kcal' : 'g'
  const bars = week.map((d) => {
    const v = daily.get(d)
    return { label: fmt(d, { weekday: 'short' }), value: v === undefined ? null : Math.round(v) }
  })
  // Any seven days but the ones to today are named, with their year when that differs.
  const title = last === today ? `${name} each day` : `${name} to ${fmt(last, { day: 'numeric', month: 'short', year: last.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' })}`
  const chosen = bars[week.indexOf(day)]?.value == null ? -1 : week.indexOf(day)

  if (log.isPending) return <div role="status" aria-busy="true" aria-label="Loading averages" className="skeleton h-80 rounded-[var(--radius-lg)]" />
  if (log.isLoadingError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-base">Couldn’t load your food log.</p>
        <button type="button" onClick={() => void log.refetch()} className={btn('secondary', 'lg')}>Try again</button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <FilterTabs label="Show" value={metric} tabs={[...METRICS]} onChange={setMetric} />
      {points.length ? (
        <MeasureLine key={metric} label="7-day average" unit={unit} points={points} format={kc}
          note={(at) => {
            const p = points[at]
            const covered = p.days < 7 ? `Average of ${p.days} logged ${p.days === 1 ? 'day' : 'days'}` : 'All 7 days logged'
            return p.date === today ? covered : `${fmt(p.date, { day: 'numeric', month: 'short' })}. ${covered}`
          }} />
      ) : (
        <p className="text-base">Nothing logged in these 30 days.</p>
      )}
      {bars.some((b) => b.value !== null) && (
        <div className="kit-tone-lilac kit-block flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
          <h2 className="flex items-center gap-2 text-lg font-extrabold leading-6"><ChartBar size={20} weight="fill" className="shrink-0" aria-hidden="true" />{title}</h2>
          <div className="[&_figure_.items-stretch]:h-16">
            <PillBars caption={`${name} each day`} format={(v) => `${kc(v)} ${unit}`} data={bars} highlight={chosen} />
          </div>
        </div>
      )}
    </div>
  )
}
