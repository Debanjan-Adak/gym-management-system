import { useSwipeStep } from '@/lib/useSwipeStep'
import { CaretLeft, CaretRight, Check } from '@phosphor-icons/react'
import { useState } from 'react'
import type { DayState } from '@/components/kit'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { formatDuration } from '@/lib/format'
import { isoWeekday, useClosedWeekdays, useGymProfile } from '@/features/public/api'
import { useClosures } from '@/features/owner/closures-api'
import { useMySubscriptions, useMyVisitTimes, useYoga } from './api'
import { timeRange, todayIST } from './dates'
import { addDays } from '@/features/owner/ist'
import { classDaysShown, shiftMonth, weekOf } from './attendance-stats'
import { btn } from '@/components/shared/styles'

// Attendance: one month at a time (a green check per visited day), and the streak rule.
// Days are IST calendar days. A streak is consecutive days with a visit; today does not break it until the day is over,
// and closed days neither break it nor count, even with a visit: the weekend, the gym's closed days and holidays
// (on a yoga plan or in yoga mode, Monday to Friday instead of the weekend).

const istDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
/** 0 = Sunday … 6 = Saturday. */
const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay()
const longDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export function streaks(days: Set<string>, today: string, closed: (d: string) => boolean = () => false) {
  let current = 0
  // Walk back from today (or yesterday while today is still open), stepping over closed days without a visit.
  for (let d = days.has(today) ? today : addDays(today, -1), guard = 0; guard < 400; d = addDays(d, -1), guard++) {
    if (days.has(d)) current++
    else if (!closed(d)) break
  }
  let max = 0
  let run = 0
  let prev = ''
  for (const d of [...days].sort()) {
    // The run carries on when every day between the two visits was a closed day.
    let joined = !!prev
    for (let g = prev && addDays(prev, 1); joined && g < d; g = addDays(g, 1)) if (!closed(g)) joined = false
    run = joined ? run + 1 : 1
    max = Math.max(max, run)
    prev = d
  }
  return { current, max }
}

/** Whether the gym was closed on a day: a weekly closed day or a holiday. */
function useClosedDay(from: string, to: string) {
  const weekly = useClosedWeekdays()
  const holidays = useClosures(from, to).data
  const subs = useMySubscriptions().data
  const { yoga } = useYoga()
  return (d: string) => {
    const w = isoWeekday(d)
    if (weekly.has(w) || holidays?.has(d)) return true
    const kind = subs?.find((s) => s.status !== 'CANCELLED' && s.start_date <= d && d <= s.end_date)?.plan_kind
    // Yoga mode counts class days only, also for weekends before the plan began.
    return yoga || kind === 'YOGA' ? w <= 5 : w >= 6
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

type Visit = { check_in: string; check_out: string | null; status: string }

const monthTitle = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** The streak and the best one, counting only days the member was due in. */
export function useStreaks(days: Set<string>) {
  const today = todayIST()
  const from = addDays(today, -400)
  const closed = useClosedDay(from, today)
  // What decides the closed days (the same queries as useClosedDay): until they are in, the count can still move.
  const gym = useGymProfile()
  const holidays = useClosures(from, today)
  const subs = useMySubscriptions()
  const counted = new Set([...days].filter((d) => !closed(d)))
  return { ...streaks(counted, today, closed), visitedToday: counted.has(today), pending: gym.isPending || holidays.isPending || subs.isPending }
}

/** The days for the day circles: this week's Monday to Friday, or in yoga mode the last three weekends. */
export function useWeekDays(days: Set<string>) {
  const today = todayIST()
  const week = weekOf(today)
  const { yoga } = useYoga()
  const shown = yoga ? classDaysShown(today) : week.slice(0, 5)
  const closed = useClosedDay(shown[0], week[6])
  const said = (d: string, options: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { ...options, timeZone: 'UTC' })
  return shown.map((d): { day: string; state: DayState; short?: string; today?: boolean } => ({
    today: d === today,
    // A weekend's letter says nothing, so yoga shows the date.
    day: yoga ? `${said(d, { weekday: 'long' })} ${said(d, { day: 'numeric' })} ${said(d, { month: 'long' })}` : said(d, { weekday: 'long' }),
    short: yoga ? said(d, { day: 'numeric' }) : undefined,
    state: closed(d) ? 'closed' : days.has(d) ? 'done' : d === today ? 'today' : d > today ? 'future' : 'missed',
  }))
}

/** One month at a time. A visited day is a green check; runs of visited days in a week are joined by a band.
 *  Tapping a day shows its visits underneath. */
export function ActivityCalendar({ month, onMonth: setMonth }: { month: string; onMonth: (m: string) => void }) {
  const query = useMyVisitTimes()
  const today = todayIST()
  const [picked, setPicked] = useState<string | null>(null)

  const byDay = new Map<string, Visit[]>()
  for (const s of query.data ?? []) {
    const d = istDay.format(new Date(s.check_in))
    byDay.set(d, [s, ...(byDay.get(d) ?? [])])
  }
  const days = new Set(byDay.keys())
  const closed = useClosedDay(addDays(today, -400), today)

  const first = `${month}-01`
  const lead = (weekday(first) + 6) % 7 // blank cells before the 1st (week starts Monday)
  const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  const cells = Array.from({ length: count }, (_, i) => addDays(first, i))
  const atNow = month >= today.slice(0, 7)
  const step = (n: number) => { setMonth(shiftMonth(month, n)); setPicked(null) }
  const swipe = useSwipeStep(() => step(-1), atNow ? null : () => step(1))
  const visits = picked ? byDay.get(picked) ?? [] : []
  const slot = (n: number) => ((lead + n) % 7)

  return (
    <section aria-labelledby="activity-title" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-2">
      <h2 id="activity-title" className="sr-only">Attendance</h2>

      {query.isPending ? (
        <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" label="Loading attendance" />
      ) : query.isLoadingError ? (
        <div role="alert" className="p-2">
          <p className="text-base">Couldn’t load your visits. Try again.</p>
          <button onClick={() => query.refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Previous month" onClick={() => step(-1)} className={btn('quiet', 'icon')}><CaretLeft size={24} aria-hidden="true" /></button>
            <h3 className="text-lg font-extrabold">{monthTitle(month)}</h3>
            <button type="button" aria-label="Next month" disabled={atNow} onClick={() => step(1)} className={btn('quiet', 'icon')}><CaretRight size={24} aria-hidden="true" /></button>
          </div>

          <div role="group" aria-label={`Days in the gym, ${monthTitle(month)}`} className="grid min-h-76 auto-rows-min grid-cols-7 text-center" {...swipe}>
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => <span key={i} aria-hidden="true" className="py-2 text-sm font-semibold text-muted-foreground">{w}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} aria-hidden="true" />)}
            {cells.map((d, n) => {
              const seen = days.has(d)
              const col = slot(n)
              const joinL = seen && col > 0 && days.has(addDays(d, -1))
              const joinR = seen && col < 6 && days.has(addDays(d, 1))
              const shut = !seen && closed(d)
              const future = d > today
              return (
                <div key={d} className="relative grid h-11 place-items-center">
                  {joinL && <span aria-hidden="true" className="absolute left-0 top-1/2 h-9 w-1/2 -translate-y-1/2" style={{ background: 'color-mix(in srgb, var(--ref-orange) 35%, transparent)' }} />}
                  {joinR && <span aria-hidden="true" className="absolute right-0 top-1/2 h-9 w-1/2 -translate-y-1/2" style={{ background: 'color-mix(in srgb, var(--ref-orange) 35%, transparent)' }} />}
                  <button
                    type="button"
                    data-day
                    aria-pressed={d === picked}
                    disabled={future}
                    aria-label={`${longDay(d)}: ${seen ? plural(byDay.get(d)!.length, 'visit') : shut ? 'day off' : 'no visit'}`}
                    onClick={() => setPicked(d === picked ? null : d)}
                    className="group relative grid h-11 w-full min-w-0 place-items-center rounded-full"
                  >
                    <span className={`grid size-9 place-items-center rounded-full text-base font-bold tabular-nums transition-transform duration-[var(--dur-press)] ease-[var(--ease-out)] group-active:scale-[0.97] motion-reduce:transition-none ${seen ? 'bg-[var(--ref-orange)] text-[var(--occ-fg)]' : future || shut ? 'text-muted-foreground' : ''} ${d === today ? 'ring-2 ring-[var(--ref-lilac)]' : d === picked ? 'ring-2 ring-muted-foreground' : ''}`}>
                      {seen ? <Check size={20} weight="bold" aria-hidden="true" /> : Number(d.slice(8))}
                    </span>
                  </button>
                </div>
              )
            })}
          </div>

          <div aria-live="polite">
            {picked && (
              <div className="mt-2 rounded-[var(--radius-md)] bg-foreground/5 p-4">
                <p className="font-semibold">{longDay(picked)}</p>
                {visits.length === 0 ? (
                  <p className="mt-1 text-base text-muted-foreground">{closed(picked) ? 'Day off' : 'No visit'}</p>
                ) : (
                  <ul className="mt-1 divide-y divide-dashed divide-border text-base tabular-nums">
                    {visits.map((v) => (
                      <li key={v.check_in} className="flex justify-between gap-3 py-2">
                        <span>{timeRange(v.check_in, v.check_out).replace('–', 'to')}</span>
                        <span className="text-muted-foreground">
                          {!v.check_out ? 'Inside now' : v.status === 'MANUALLY_CLOSED' ? 'Auto-closed' : formatDuration(v.check_in, v.check_out)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
