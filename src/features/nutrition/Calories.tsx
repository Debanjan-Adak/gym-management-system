import { ChartBar, Flame } from '@phosphor-icons/react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { PillBars } from '@/components/kit/PillBars'
import { DotText } from '@/components/shared/Figure'
import { SlidePager } from '@/components/shared/SlidePager'
import { dots, fmt, kc, monthOf, shift } from './days'
import { add, nutrientsOf, useRangeLog, ZERO, type Nutrients, type Target } from './nutrition-api'

/** Calories from protein, carbs and fat in the colours of their tiles (the tiles are the key), then what is left of the
 *  target as a grey track. 4, 4 and 9 kcal a gram, scaled so the three add up to the calories eaten. */
function MacroBar({ eaten, target }: { eaten: Nutrients; target: number | null }) {
  const raw = [
    { name: 'Protein', tone: 'lilac', kcal: eaten.protein_g * 4 },
    { name: 'Carbs', tone: 'pink', kcal: eaten.carbs_g * 4 },
    { name: 'Fat', tone: 'yellow', kcal: eaten.fat_g * 9 },
  ]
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

/** The chosen day, bare on the page: what is left of the target, what was eaten, and the bar. */
export function CaloriesLeft({ eaten, target, targetLoading, loading }: { eaten: Nutrients; target: Target | null; targetLoading: boolean; loading: boolean }) {
  if (loading) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading calories" className="flex flex-col gap-2">
        <div className="skeleton h-6 w-32 rounded-full" /><div className="skeleton h-14 w-48 rounded-[var(--radius-md)]" /><div className="skeleton h-6 w-40 rounded-full" /><div className="skeleton h-10 rounded-[var(--radius-md)]" />
      </div>
    )
  }
  const left = (target?.kcal ?? 0) - eaten.kcal
  return (
    <section aria-label="Calories" className="flex flex-col gap-2">
      <h2 className="flex items-center gap-2 text-base leading-6"><Flame size={20} weight="fill" className="shrink-0" aria-hidden="true" />{!target ? 'Calories eaten' : left >= 0 ? 'Calories left' : 'Calories over'}</h2>
      <div className="[container-type:inline-size]">
        <p className="dot-num whitespace-nowrap" style={dots(kc(target ? Math.abs(left) : eaten.kcal), '3.5rem', '4.5rem')}><DotText value={kc(target ? Math.abs(left) : eaten.kcal)} /><span className="unit !text-2xl">kcal</span></p>
      </div>
      {target ? <p className="text-base leading-6 text-muted-foreground">{kc(eaten.kcal)} of {kc(target.kcal)}<span className="sr-only"> eaten</span></p>
        : !targetLoading && <Link to="/member/profile" className="flex min-h-11 items-center self-start text-base font-bold underline">Finish your health profile</Link>}
      <MacroBar eaten={eaten} target={target?.kcal ?? null} />
    </section>
  )
}

/** The average of the logged days: a bar for each of the seven days in the date circles, or for each seven days of the
 *  chosen day's month (31 bars are too thin to read or tap on a phone). */
function Average({ view, day, week }: { view: 'week' | 'month'; day: string; week: string[] }) {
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
  const note = log.isError ? 'Couldn’t load' : 'Nothing logged'
  const label = view === 'month' ? 'Month average' : '7-day average'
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
export function Averages(props: { day: string; week: string[] }) {
  return (
    <SlidePager label="Calories over time" dots="below" pages={[
      { key: 'week', node: <Average view="week" {...props} /> },
      { key: 'month', node: <Average view="month" {...props} /> },
    ]} />
  )
}
