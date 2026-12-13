import { Fire } from '@phosphor-icons/react'
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { FILLED, StatTile } from '@/components/shared/StatTile'
import { formatDuration } from '@/lib/format'
import { isoWeekday, useClosedWeekdays } from '@/features/public/api'
import { useClosures } from '@/features/owner/closures-api'
import { useMySubscriptions, useMyVisitTimes } from './api'
import { timeRange, todayIST } from './dates'

// A year of gym visits laid out like GitHub's contribution graph: one column per week (Sunday on top), a day in
// the gym is solid orange (one visit a day is allowed). Tapping a day shows its visit underneath.
// Days are IST calendar days. A streak is consecutive days with a visit; today does not break it until the day is over,
// and days the member was not due in never break it: the gym's closed days and holidays, Sundays on a gym plan
// (yoga only), and Monday to Friday on a yoga plan.

const WEEKS = 53
const istDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
/** 0 = Sunday … 6 = Saturday. */
const weekday = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay()
const monthName = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })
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
  return (d: string) => {
    const w = isoWeekday(d)
    if (weekly.has(w) || holidays?.has(d)) return true
    const kind = subs?.find((s) => s.status !== 'CANCELLED' && s.start_date <= d && d <= s.end_date)?.plan_kind
    return (kind === 'GYM' && w === 7) || (kind === 'YOGA' && w <= 5)
  }
}

/** Home tile: the current streak, opening Attendance where the calendar is. */
export function StreakCard() {
  const query = useMyVisitTimes()
  const days = new Set((query.data ?? []).map((s) => istDay.format(new Date(s.check_in))))
  const closed = useClosedDay(addDays(todayIST(), -400), todayIST())
  const { current, max } = streaks(days, todayIST(), closed)
  return (
    <StatTile
      label="Day streak"
      value={query.isError ? '–' : String(current)}
      loading={query.isPending}
      aside={<Fire size={20} weight={current > 0 ? 'fill' : 'regular'} className={current > 0 ? '' : 'text-muted-foreground'} aria-hidden="true" />}
      note={query.isError ? 'Couldn’t load' : `Max ${max} ${max === 1 ? 'day' : 'days'}`}
      to="/member/attendance"
      // No streak: a plain tile. Then light orange for 1-2 days, deeper at 3-6, full orange from a week.
      className={`tile-hero h-full ${current > 0 ? `${FILLED} text-[var(--occ-fg)] ${current >= 7 ? 'bg-[var(--streak-3)]!' : current >= 3 ? 'bg-[var(--streak-2)]!' : 'bg-[var(--streak-1)]!'}` : ''}`}
    />
  )
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

type Visit = { check_in: string; check_out: string | null; status: string }

export function ActivityCalendar() {
  const query = useMyVisitTimes()
  const scroller = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const today = todayIST()
  const start = addDays(today, -weekday(today) - (WEEKS - 1) * 7)

  // Visits and minutes in the gym per day. A visit still open counts up to now; one auto-closed after 12 hours has no
  // real check-out, so it adds no time.
  const byDay = new Map<string, Visit[]>()
  const minutes = new Map<string, number>()
  for (const s of query.data ?? []) {
    const d = istDay.format(new Date(s.check_in))
    byDay.set(d, [s, ...(byDay.get(d) ?? [])])
    const end = s.status === 'MANUALLY_CLOSED' ? Date.parse(s.check_in) : s.check_out ? Date.parse(s.check_out) : Date.now()
    minutes.set(d, (minutes.get(d) ?? 0) + Math.max(0, end - Date.parse(s.check_in)) / 60_000)
  }
  const days = new Set(byDay.keys())
  const closed = useClosedDay(addDays(start, -40), today)
  const { current, max } = streaks(days, today, closed)

  // On a narrow phone the year is wider than the card: open on the latest weeks, older ones are a swipe to the left.
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth
  }, [query.isSuccess])

  const focusDay = (d: string) => grid.current?.querySelector<HTMLButtonElement>(`[data-day="${d}"]`)?.focus()
  // Arrow keys move one day (up/down) or one week (left/right), like a date picker.
  const onKey = (e: KeyboardEvent, d: string) => {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = addDays(d, step)
    if (next < start || next > today) return
    setPicked(next)
    focusDay(next)
  }

  const cells = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(start, i)).filter((d) => d <= today)
  const months = Array.from({ length: WEEKS }, (_, c) => addDays(start, c * 7))
    .map((first, c, all) => ({ c, label: c === 0 || first.slice(5, 7) !== all[c - 1].slice(5, 7) ? monthName(first) : '' }))
    // Like GitHub: skip a month label squeezed into the first week or two, it would run into the next one.
    .filter((m, i, all) => m.label && !(i === 0 && all.slice(1, 3).some((n) => n.label)))
  const focusable = picked ?? today
  const visits = picked ? byDay.get(picked) ?? [] : []

  return (
    <section aria-labelledby="activity-title" className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-6">
      <h2 id="activity-title" className="text-lg font-extrabold leading-none">Activity</h2>

      {query.isPending ? (
        <SkeletonCard className="mt-4 h-48 rounded-[var(--radius-md)]" label="Loading activity" />
      ) : query.isError ? (
        <div role="alert" className="mt-4">
          <p className="text-sm">Couldn&apos;t load your activity</p>
          <button onClick={() => query.refetch()} className="mt-3 h-12 rounded-full border px-5 text-sm">Try again</button>
        </div>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-[var(--tile-gap)]">
            {[{ label: 'Current streak', value: current }, { label: 'Max streak', value: max }].map((s) => (
              <div key={s.label} className="rounded-[var(--radius-md)] bg-[var(--surface-2)] p-3">
                <dt className="text-sm text-muted-foreground">{s.label}</dt>
                <dd className="mt-1 flex items-center gap-1.5">
                  <Fire size={22} weight={s.value > 0 ? 'fill' : 'regular'} className={`shrink-0 ${s.value > 0 ? 'text-[var(--visit)]' : 'text-muted-foreground'}`} aria-hidden="true" />
                  <span className="dot-num text-2xl">{s.value}</span>
                  <span className="text-sm text-muted-foreground">{s.value === 1 ? 'day' : 'days'}</span>
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-4 rounded-[var(--radius-md)] border px-3 pb-3 pt-2">
            <div ref={scroller} className="overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div
                ref={grid}
                role="group"
                aria-label="Days in the gym, last 12 months"
                className="grid min-w-[720px] gap-[3px] text-xs text-muted-foreground"
                style={{ gridTemplateColumns: `auto repeat(${WEEKS}, minmax(0, 1fr))`, gridTemplateRows: 'auto repeat(7, auto)' }}
              >
                {months.map((m) => (
                  <span key={m.c} aria-hidden="true" className="min-w-0 overflow-hidden whitespace-nowrap leading-none" style={{ gridColumn: `${Math.min(m.c, WEEKS - 3) + 2} / span 3`, gridRow: 1 }}>{m.label}</span>
                ))}
                {/* Weekday labels stay put while the weeks swipe under them on a phone. */}
                <span aria-hidden="true" className="sticky left-0 z-10 grid grid-rows-7 gap-[3px] bg-card pr-1 shadow-[3px_0_0_var(--surface)]" style={{ gridColumn: 1, gridRow: '2 / 9' }}>
                  {['', 'Mon', '', 'Wed', '', 'Fri', ''].map((w, i) => <span key={i} className="self-center leading-none">{w}</span>)}
                </span>
                {cells.map((d, i) => {
                  const min = minutes.get(d)
                  const shut = min === undefined && closed(d)
                  return (
                    <button
                      key={d}
                      type="button"
                      data-day={d}
                      tabIndex={d === focusable ? 0 : -1}
                      aria-pressed={d === picked}
                      aria-label={`${longDay(d)}: ${shut ? 'day off' : min === undefined ? 'no visit' : plural(byDay.get(d)!.length, 'visit')}`}
                      onClick={() => setPicked(d === picked ? null : d)}
                      onKeyDown={(e) => onKey(e, d)}
                      className={`aspect-square min-h-0 min-w-0 rounded-[2px] outline-offset-1 focus-visible:outline-2 focus-visible:outline-foreground ${d === picked ? 'outline outline-2 outline-foreground' : 'shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]'}`}
                      // A closed day is an empty outline: not a missed day.
                      style={{ gridColumn: Math.floor(i / 7) + 2, gridRow: (i % 7) + 2, background: shut ? 'transparent' : min === undefined ? 'var(--surface-2)' : 'var(--visit)', boxShadow: shut ? 'inset 0 0 0 1px var(--border)' : undefined }}
                    />
                  )
                })}
              </div>
            </div>
            <p className="mt-2 flex items-center gap-4 text-xs text-muted-foreground" aria-hidden="true">
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-[2px] bg-[var(--visit)]" />Visited</span>
              <span className="flex items-center gap-1.5"><span className="size-3 rounded-[2px] shadow-[inset_0_0_0_1px_var(--border)]" />Day off</span>
            </p>
          </div>

          <div aria-live="polite">
            {picked && (
              <div className="mt-3 rounded-[var(--radius-md)] bg-[var(--surface-2)] p-3">
                <p className="font-semibold">{longDay(picked)}</p>
                {visits.length === 0 ? (
                  <p className="mt-1 text-sm text-muted-foreground">{closed(picked) ? 'Day off' : 'No visit'}</p>
                ) : (
                  <>
                    <ul className="mt-1 divide-y divide-dashed divide-border text-sm tabular-nums">
                      {visits.map((v) => (
                        <li key={v.check_in} className="flex justify-between gap-3 py-2">
                          <span>{timeRange(v.check_in, v.check_out)}</span>
                          <span className="text-muted-foreground">
                            {!v.check_out ? 'Inside now' : v.status === 'MANUALLY_CLOSED' ? 'Auto-closed' : formatDuration(v.check_in, v.check_out)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
