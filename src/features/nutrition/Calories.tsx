import { ChartBar } from '@phosphor-icons/react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { PillBars } from '@/components/kit/PillBars'
import { Digits, DotText } from '@/components/shared/Figure'
import { SlidePager } from '@/components/shared/SlidePager'
import { dots, fmt, kc, monthOf, shift } from './days'
import { add, nutrientsOf, useRangeLog, ZERO, type Nutrients, type Target } from './nutrition-api'

/** The three macros and their colours in the calorie bar. */
const MACROS = [
  { key: 'protein_g', name: 'Protein', tone: 'lilac', perGram: 4 },
  { key: 'carbs_g', name: 'Carbs', tone: 'pink', perGram: 4 },
  { key: 'fat_g', name: 'Fat', tone: 'yellow', perGram: 9 },
] as const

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
export function CaloriesLeft({ eaten, target, targetLoading, loading }: { eaten: Nutrients; target: Target | null; targetLoading: boolean; loading: boolean }) {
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
      {!target && !targetLoading && <Link to="/member/profile" className="flex min-h-11 items-center self-start text-base font-bold underline">Finish your health profile</Link>}
      <MacroBar eaten={eaten} target={target?.kcal ?? null} />
      <div className="mt-2"><Macros grams={eaten} /></div>
    </section>
  )
}

/** The average of the logged days: a bar for each of the seven days in the date circles, or for each seven days of the
 *  chosen day's month (31 bars are too thin to read or tap on a phone). */
function Average({ view, day, today, week }: { view: 'week' | 'month'; day: string; today: string; week: string[] }) {
  const range = view === 'week' ? { from: week[0], to: week[week.length - 1] } : monthOf(day)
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
  const note = log.isLoadingError ? 'Couldn’t load' : 'Nothing logged'
  // Any week or month but the current one is named, with its year when that differs.
  const year = (d: string) => (d.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' as const)
  const label = view === 'month'
    ? day.slice(0, 7) === today.slice(0, 7) ? 'Month average' : `${fmt(day, { month: 'long', year: year(day) })} average`
    : range.to === today ? '7-day average' : `7 days to ${fmt(range.to, { day: 'numeric', month: 'short', year: year(range.to) })}`
  // Nothing to average: the label and why, the rest held unseen so the card keeps its height.
  const empty = logged.length ? '' : 'invisible'

  return (
    <div className={`kit-tone-${view === 'week' ? 'lilac' : 'pink'} kit-block flex flex-col gap-4 rounded-[var(--radius-lg)] p-4 ${log.isPending ? 'skeleton tile-loading' : ''}`}
      {...(log.isPending && { role: 'status', 'aria-busy': true, 'aria-label': `Loading ${label}` })}>
      <h2 className="flex items-center gap-2 text-lg font-extrabold leading-6"><ChartBar size={20} weight="fill" className="shrink-0" aria-hidden="true" />{label}</h2>
      {!logged.length && <p className="text-base leading-6">{note}</p>}
      <div className="[container-type:inline-size]">
        <p aria-hidden={!logged.length} className={`dot-num whitespace-nowrap ${empty}`} style={dots(kc(average), '3.5rem', '4.5rem')}><DotText key={log.isPending ? 'loading' : 'ready'} value={kc(average)} /><span className="unit !text-2xl">kcal</span></p>
      </div>
      <div className={`[&_figure_.items-stretch]:h-16 ${empty}`}>
        <PillBars caption={view === 'week' ? 'Calories each day' : 'Average calories a day, for the seven days from each date'} format={kc} data={data} highlight={data[at]?.value == null ? -1 : at} />
      </div>
    </div>
  )
}

/** The week and the month of the chosen day, a swipe apart. */
export function Averages(props: { day: string; today: string; week: string[] }) {
  return (
    <SlidePager label="Calories over time" dots="below" pages={[
      { key: 'week', node: <Average view="week" {...props} /> },
      { key: 'month', node: <Average view="month" {...props} /> },
    ]} />
  )
}
