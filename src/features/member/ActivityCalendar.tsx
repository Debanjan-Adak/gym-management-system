import { CaretLeft, CaretRight, Check, Fire, Moon } from '@phosphor-icons/react'
import { useState } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { FILLED, StatTile } from '@/components/shared/StatTile'
import { formatDuration } from '@/lib/format'
import { isoWeekday, useClosedWeekdays } from '@/features/public/api'
import { useClosures } from '@/features/owner/closures-api'
import { useMySubscriptions, useMyVisitTimes } from './api'
import { timeRange, todayIST } from './dates'
import { addDays } from '@/features/owner/ist'
import { btn } from '@/components/shared/styles'

// Attendance: the streak, then one month at a time (a green check per visited day).
// Days are IST calendar days. A streak is consecutive days with a visit; today does not break it until the day is over,
// and days the member was not due in never break it: the gym's closed days and holidays, Sundays on a gym plan
// (yoga only), and Monday to Friday on a yoga plan.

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

const monthTitle = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const shiftMonth = (m: string, n: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}

/** Attendance: the streak up top, one month at a time. A visited day is a green check; runs of visited days
 *  in a week are joined by a band. Tapping a day shows its visits underneath. */
export function ActivityCalendar() {
  const query = useMyVisitTimes()
  const today = todayIST()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [picked, setPicked] = useState<string | null>(null)

  const byDay = new Map<string, Visit[]>()
  for (const s of query.data ?? []) {
    const d = istDay.format(new Date(s.check_in))
    byDay.set(d, [s, ...(byDay.get(d) ?? [])])
  }
  const days = new Set(byDay.keys())
  const closed = useClosedDay(addDays(today, -400), today)
  const { current, max } = streaks(days, today, closed)

  const first = `${month}-01`
  const lead = (weekday(first) + 6) % 7 // blank cells before the 1st (week starts Monday)
  const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  const cells = Array.from({ length: count }, (_, i) => addDays(first, i))
  const attended = cells.filter((d) => days.has(d)).length
  const off = cells.filter((d) => d <= today && !days.has(d) && closed(d)).length
  const atNow = month >= today.slice(0, 7)
  const visits = picked ? byDay.get(picked) ?? [] : []
  const slot = (n: number) => ((lead + n) % 7)

  return (
    <section aria-labelledby="activity-title" className="mb-4">
      <h2 id="activity-title" className="sr-only">Attendance</h2>

      {query.isPending ? (
        <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" label="Loading attendance" />
      ) : query.isError ? (
        <div role="alert">
          <p className="text-sm">Couldn&apos;t load your attendance</p>
          <button onClick={() => query.refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
        </div>
      ) : (
        <>
          <div className="mb-6">
            <div className="flex items-center gap-4">
              <p className="dot-num text-[8rem] leading-none" style={{ marginBlock: 0 }}>{current}</p>
              <Fire size={96} weight="fill" className={`shrink-0 ${current > 0 ? 'flame-flicker text-[var(--visit)]' : 'text-muted-foreground'}`} aria-hidden="true" />
            </div>
            <p className="mt-2 text-xl font-semibold text-muted-foreground">streak {current === 1 ? 'day' : 'days'}</p>
          </div>

          <div className="mb-4 flex items-center justify-between">
            <button type="button" aria-label="Previous month" onClick={() => { setMonth(shiftMonth(month, -1)); setPicked(null) }} className={btn('quiet', 'icon')}><CaretLeft size={24} aria-hidden="true" /></button>
            <h3 className="text-lg font-extrabold">{monthTitle(month)}</h3>
            <button type="button" aria-label="Next month" disabled={atNow} onClick={() => { setMonth(shiftMonth(month, 1)); setPicked(null) }} className={btn('quiet', 'icon')}><CaretRight size={24} aria-hidden="true" /></button>
          </div>

          <dl className="mb-4 grid grid-cols-2 gap-[var(--tile-gap)]">
            {[{ label: 'Days practiced', value: attended, icon: <Check size={16} weight="bold" aria-hidden="true" /> }, { label: 'Days off', value: off, icon: <Moon size={16} weight="bold" aria-hidden="true" /> }].map((t) => (
              <div key={t.label} className="flex items-center gap-3 rounded-[var(--radius-lg)] border bg-card p-4">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-[var(--occ-low-bg)] text-[var(--occ-low-bg)]">{t.icon}</span>
                <div>
                  <dd className="dot-num text-3xl leading-none">{t.value}</dd>
                  <dt className="mt-2 text-base text-muted-foreground">{t.label}</dt>
                </div>
              </div>
            ))}
          </dl>

          <div role="group" aria-label={`Days in the gym, ${monthTitle(month)}`} className="mb-4 grid grid-cols-7 gap-y-2 text-center">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => <span key={i} aria-hidden="true" className="pb-2 text-sm font-semibold text-muted-foreground">{w}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} aria-hidden="true" />)}
            {cells.map((d, n) => {
              const seen = days.has(d)
              const col = slot(n)
              const joinL = seen && col > 0 && days.has(addDays(d, -1))
              const joinR = seen && col < 6 && days.has(addDays(d, 1))
              const shut = !seen && closed(d)
              const future = d > today
              return (
                <div key={d} className="relative grid h-12 place-items-center">
                  {joinL && <span aria-hidden="true" className="absolute inset-y-1 left-0 w-1/2 bg-[color-mix(in_oklab,var(--occ-low-bg)_30%,var(--background))]" />}
                  {joinR && <span aria-hidden="true" className="absolute inset-y-1 right-0 w-1/2 bg-[color-mix(in_oklab,var(--occ-low-bg)_30%,var(--background))]" />}
                  <button
                    type="button"
                    aria-pressed={d === picked}
                    disabled={future}
                    aria-label={`${longDay(d)}: ${seen ? plural(byDay.get(d)!.length, 'visit') : shut ? 'day off' : 'no visit'}`}
                    onClick={() => setPicked(d === picked ? null : d)}
                    className={`relative grid size-11 place-items-center rounded-full text-base font-bold tabular-nums transition-transform duration-[var(--dur-press)] ease-[var(--ease-out)] active:scale-[0.97] motion-reduce:transition-none ${seen ? 'bg-[var(--occ-low-bg)] text-[var(--occ-fg)]' : future || shut ? 'text-muted-foreground' : ''} ${d === today ? 'ring-2 ring-[var(--ref-lilac)] ring-offset-2 ring-offset-background' : d === picked ? 'ring-2 ring-muted-foreground' : ''}`}
                  >
                    {seen ? <Check size={20} weight="bold" aria-hidden="true" /> : Number(d.slice(8))}
                  </button>
                </div>
              )
            })}
          </div>

          <div aria-live="polite">
            {picked && (
              <div className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4">
                <p className="font-semibold">{longDay(picked)}</p>
                {visits.length === 0 ? (
                  <p className="mt-1 text-sm text-muted-foreground">{closed(picked) ? 'Day off' : 'No visit'}</p>
                ) : (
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
                )}
              </div>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-[var(--tile-gap)]">
            {[{ label: 'Best streak', value: max }, { label: 'Total visits', value: days.size }].map((t) => (
              <div key={t.label} className="rounded-[var(--radius-lg)] border bg-card p-4">
                <dt className="text-base text-muted-foreground">{t.label}</dt>
                <dd className="dot-num mt-2 text-4xl leading-none">{t.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  )
}
