import { useSwipeStep } from '@/lib/useSwipeStep'
import { DateNav } from '@/components/shared/DateNav'
import { useState } from 'react'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Amount, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatDuration } from '@/lib/format'
import { shortDate, shortTime } from '@/lib/short'
import { useMemberSessions } from './people-api'
import { addDays, clock12, DAY_LETTERS, DAY_NAMES, istParts, istStart, mondayOf, todayIst } from './ist'

export type Visit = { id: string; check_in: string; check_out: string | null; status?: string }
type View = 'day' | 'week' | 'month'

const HOUR_H = 18 // px per hour: the whole day is a small strip, not a page
const label = (h: number) => `${h % 12 || 12}${h < 12 ? 'A' : 'P'}`
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' })
const monthStart = (d: string) => `${d.slice(0, 7)}-01`
const addMonths = (d: string, n: number) => {
  const x = new Date(`${monthStart(d)}T00:00:00Z`)
  x.setUTCMonth(x.getUTCMonth() + n)
  return x.toISOString().slice(0, 10)
}
/** Hour grid: one column per day, each visit a block at its time of day. */
function TimeGrid({ days, visits, today, onPick }: { days: string[]; visits: Visit[]; today: string; onPick: (d: string) => void }) {
  const [nowMinutes] = useState(() => istParts(new Date().toISOString()).minutes)
  const byDay = new Map<string, { id: string; start: number; end: number; open: boolean; auto: boolean }[]>()
  for (const v of visits) {
    const a = istParts(v.check_in)
    const end = v.check_out ? istParts(v.check_out) : null
    // A visit that runs past midnight is cut at the end of its first day.
    const endMin = end && end.date === a.date ? end.minutes : end ? 24 * 60 : nowMinutes
    const list = byDay.get(a.date) ?? []
    list.push({ id: v.id, start: a.minutes, end: Math.max(endMin, a.minutes + 15), open: !v.check_out, auto: v.status === 'MANUALLY_CLOSED' })
    byDay.set(a.date, list)
  }
  // Only the hours they actually came, one either side; 6am to 10pm when there is nothing to show.
  const hrs = visits.map((v) => Math.floor(istParts(v.check_in).minutes / 60))
  const FIRST_HOUR = hrs.length ? Math.max(0, Math.min(...hrs) - 1) : 6
  const LAST_HOUR = hrs.length ? Math.min(23, Math.max(...hrs, ...visits.map((v) => (v.check_out ? Math.floor(istParts(v.check_out).minutes / 60) : 0))) + 1) : 21
  const hours = Array.from({ length: Math.max(LAST_HOUR - FIRST_HOUR + 1, 6) }, (_, i) => FIRST_HOUR + i)
  const rowH = HOUR_H
  return (
    <div className="grid gap-x-px" style={{ gridTemplateColumns: `1.75rem repeat(${days.length}, minmax(0, 1fr))` }}>
      <div />
      {days.map((d) => {
        const n = byDay.get(d)?.length ?? 0
        const dow = istParts(`${d}T00:00:00+05:30`).dow
        const head = (
          <>
            <span className="block text-xs font-semibold text-muted-foreground">{DAY_LETTERS[dow]}</span>
            <span className={`mx-auto mt-1 grid size-8 place-items-center rounded-full font-dot text-xl leading-none ${d === today ? 'bg-[var(--success)] text-black' : ''}`}>{Number(d.slice(8))}</span>
            {n > 1 && <span className="mt-1 block text-xs font-semibold leading-none text-accent">x{n}</span>}
          </>
        )
        return (
          <button key={d} type="button" onClick={() => onPick(d)} aria-label={`Open ${fmt(d, { day: 'numeric', month: 'long' })}`} className="pb-2 text-center">{head}</button>
        )
      })}
      <div className="relative" style={{ height: hours.length * rowH }} aria-hidden="true">
        {hours.map((h, i) => (
          <span key={h} className="absolute right-1 -translate-y-1/2 text-xs font-semibold leading-none text-muted-foreground tabular-nums" style={{ top: i * rowH }}>{label(h)}</span>
        ))}
      </div>
      {days.map((d) => (
        <div key={d} className="relative border-l border-dashed border-border" style={{ height: hours.length * rowH }}>
          {hours.map((h, i) => (
            <div key={h} className="absolute inset-x-0 border-t border-dashed border-border/60" style={{ top: i * rowH }} />
          ))}
          {(byDay.get(d) ?? []).map((b) => {
            const top = ((Math.max(b.start, FIRST_HOUR * 60) - FIRST_HOUR * 60) / 60) * rowH
            const height = Math.max(((Math.min(b.end, (hours[hours.length - 1] + 1) * 60) - Math.max(b.start, FIRST_HOUR * 60)) / 60) * rowH, 8)
            return (
              <div
                key={b.id}
                title={`${clock12(b.start)} to ${b.open ? 'now' : clock12(b.end)}`}
                className={`absolute inset-x-1 rounded-full ${b.auto ? 'bg-[var(--occ-mid-bg)]' : 'bg-[var(--success)]'} ${b.open ? 'ring-2 ring-white' : ''}`}
                style={{ top, height }}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** One day in words: when they came, when they left and how long they stayed. */
function DayVisits({ visits, pending }: { visits: Visit[]; pending: boolean }) {
  if (pending) return <div role="status" aria-busy="true" aria-label="Loading visits" className="skeleton h-28 rounded-[var(--radius-md)]" />
  if (visits.length === 0) return <p className="rounded-[var(--radius-md)] bg-secondary p-4 text-base text-muted-foreground">No visit this day</p>
  return (
    <ul className="flex flex-col gap-2">
      {[...visits].sort((a, b) => a.check_in.localeCompare(b.check_in)).map((v) => {
        const auto = v.status === 'MANUALLY_CLOSED'
        return (
          <li key={v.id} className="rounded-[var(--radius-md)] bg-secondary p-4">
            <dl className="flex items-center gap-3">
              <div><dt className="text-base text-muted-foreground">In</dt><dd className="whitespace-nowrap text-xl font-black tabular-nums">{shortTime(v.check_in)}</dd></div>
              <div className="flex min-w-0 flex-1 items-center gap-2 text-center">
                <span aria-hidden="true" className="h-2 min-w-2 flex-1 rounded-full bg-[var(--success)]" />
                <dt className="sr-only">Stayed</dt>
                <dd className="text-base font-bold">{!v.check_out ? 'Inside now' : auto ? 'Did not tap out' : formatDuration(v.check_in, v.check_out)}</dd>
                <span aria-hidden="true" className={`h-2 min-w-2 flex-1 rounded-full ${v.check_out && !auto ? 'bg-[var(--success)]' : 'bg-foreground/20'}`} />
              </div>
              <div className="text-right"><dt className="text-base text-muted-foreground">Out</dt><dd className="whitespace-nowrap text-xl font-black tabular-nums">{v.check_out && !auto ? shortTime(v.check_out) : '–'}</dd></div>
            </dl>
          </li>
        )
      })}
    </ul>
  )
}

/** How often and how long, in one line under the week. */
function WeekSummary({ visits }: { visits: Visit[] }) {
  const done = visits.filter((v) => v.check_out && v.status !== 'MANUALLY_CLOSED')
  const mean = done.reduce((sum, v) => sum + Date.parse(v.check_out!) - Date.parse(v.check_in), 0) / done.length
  return (
    <p className="mt-3 text-base font-bold">
      {visits.length === 0 ? 'No visits this week' : `${visits.length} ${visits.length === 1 ? 'visit' : 'visits'}`}
      {done.length > 0 && `, about ${formatDuration(new Date(0).toISOString(), new Date(mean).toISOString())} each`}
    </p>
  )
}

/** One month: a round chip per day, filled when they came, tap to open that day. */
function MonthGrid({ anchor, visits, today, onPick }: { anchor: string; visits: Visit[]; today: string; onPick: (d: string) => void }) {
  const counts = new Map<string, number>()
  for (const v of visits) {
    const d = istParts(v.check_in).date
    counts.set(d, (counts.get(d) ?? 0) + 1)
  }
  const first = monthStart(anchor)
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  const total = new Date(Date.UTC(Number(first.slice(0, 4)), Number(first.slice(5, 7)), 0)).getUTCDate()
  return (
    <div>
      <div className="mb-2 grid grid-cols-7 text-center text-xs font-semibold text-muted-foreground">
        {DAY_NAMES.map((n) => <span key={n}>{n}</span>)}
      </div>
      {/* Always six weeks tall, so a long month never pushes the page into a scrollbar and narrows it. */}
      <div className="grid min-h-77 auto-rows-min grid-cols-7 gap-y-1">
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: total }, (_, i) => {
          const d = addDays(first, i)
          const n = counts.get(d) ?? 0
          const future = d > today
          return (
            <button
              key={d}
              type="button"
              disabled={future}
              onClick={() => onPick(d)}
              aria-label={`${fmt(d, { day: 'numeric', month: 'long' })}${n ? `, ${n} ${n === 1 ? 'visit' : 'visits'}` : ', no visits'}`}
              className={`mx-auto grid aspect-square w-full max-w-9 place-items-center rounded-full text-sm font-bold tabular-nums transition-colors duration-[var(--dur-fast)] disabled:opacity-30 ${n ? 'bg-[var(--success)] text-black' : 'text-foreground hover:bg-foreground/10'} ${d === today ? 'ring-2 ring-foreground' : ''}`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      <p className="mt-3 flex items-center gap-2 text-sm font-medium text-[var(--text-muted)]">
        <span className="size-3 rounded-full bg-[var(--success)]" aria-hidden="true" />Came that day
      </p>
    </div>
  )
}

/** A member's entry chart with the class schedule's controls: Day / Week / Month, arrows either side of the dates. */
export function EntryCalendar({ memberId, mode = 'chart' }: { memberId: string | undefined; mode?: 'chart' | 'list' }) {
  const today = todayIst()
  const [view, setView] = useState<View>('week')
  const [anchor, setAnchor] = useState(today)

  const start = view === 'day' ? anchor : view === 'week' ? mondayOf(anchor) : monthStart(anchor)
  const next = view === 'day' ? addDays(anchor, 1) : view === 'week' ? addDays(start, 7) : addMonths(anchor, 1)
  const prev = view === 'day' ? addDays(anchor, -1) : view === 'week' ? addDays(start, -7) : addMonths(anchor, -1)
  const end = view === 'day' ? addDays(start, 1) : view === 'week' ? addDays(start, 7) : addMonths(anchor, 1)
  const q = useMemberSessions(memberId, istStart(start), istStart(end))
  const visits = q.data ?? []
  const canNext = next <= today
  const swipe = useSwipeStep(() => setAnchor(prev), canNext ? () => setAnchor(next) : null)

  const range =
    view === 'day' ? fmt(anchor, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : view === 'week' ? `${fmt(start, { day: 'numeric', month: 'short' })} – ${fmt(addDays(start, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`
    : fmt(start, { month: 'long', year: 'numeric' })
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const open = (d: string) => { setAnchor(d); setView('day') }

  return (
    <section aria-label="Entry chart" className="rounded-[var(--radius-lg)] border bg-card p-3 lg:p-4">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <FilterTabs label="View" value={view} onChange={setView} tabs={[{ id: 'day', label: 'Day' }, { id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }]} />
        <DateNav unit={view} label={range} onPrev={() => setAnchor(prev)} onNext={() => setAnchor(next)} canNext={canNext} />
      </div>

      {mode === 'chart' && <div {...swipe}>{view === 'month'
        ? <MonthGrid anchor={anchor} visits={visits} today={today} onPick={open} />
        : view === 'day' ? <DayVisits visits={visits} pending={q.isPending} />
        : <><TimeGrid days={days} visits={visits} today={today} onPick={open} />{!q.isPending && <WeekSummary visits={visits} />}</>}</div>}

      {mode === 'list' && <div>
        <QueryList query={q} emptyTitle={`No visits ${view === 'day' ? 'this day' : view === 'week' ? 'this week' : 'this month'}`}>
          {(rows) => (
            <ListCard pageSize={7}>
              {rows.map((v) => (
                <CompactRow
                  key={v.id}
                  title={`${new Date(v.check_in).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' })} ${shortDate(v.check_in)}`}
                  tag={!v.check_out ? <RowTag tone="good">Inside now</RowTag> : v.status === 'MANUALLY_CLOSED' ? <RowTag tone="warn">Auto-closed</RowTag> : undefined}
                  meta={v.check_out ? `${shortTime(v.check_in)} to ${shortTime(v.check_out)}` : `In at ${shortTime(v.check_in)}`}
                  value={v.check_out ? <Amount value={formatDuration(v.check_in, v.check_out)} /> : undefined}
                />
              ))}
            </ListCard>
          )}
        </QueryList>
      </div>}
    </section>
  )
}
