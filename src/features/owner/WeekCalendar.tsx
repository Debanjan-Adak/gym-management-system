import { SignIn, SignOut } from '@phosphor-icons/react'
import { useState } from 'react'
import { DateNav } from '@/components/shared/DateNav'
import { Amount, CompactRow, ListCard, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { formatDuration } from '@/lib/format'
import { shortDate, shortTime } from '@/lib/short'
import { useSwipeStep } from '@/lib/useSwipeStep'
import { addDays, DAY_NAMES, istParts, istStart, todayIst } from './ist'
import { useMemberSessions } from './people-api'

type Visit = { id: string; check_in: string; check_out: string | null; status?: string }

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { ...o, timeZone: 'UTC' })
const monthStart = (d: string) => `${d.slice(0, 7)}-01`
const addMonths = (d: string, n: number) => {
  const x = new Date(`${monthStart(d)}T00:00:00Z`)
  x.setUTCMonth(x.getUTCMonth() + n)
  return x.toISOString().slice(0, 10)
}
/** The hour as a calendar cell can hold it: "7 am". */
const hour = (minutes: number) => { const h = Math.floor(minutes / 60); return `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}` }

/** The chosen day in words: when they came in (green), when they left (red) and how long they stayed. */
function DayVisits({ day, visits }: { day: string; visits: Visit[] }) {
  return (
    <section aria-label="Chosen day" aria-live="polite" className="mt-4 border-t border-[var(--border-strong)] pt-4">
      <h3 className="text-lg font-extrabold leading-6">{fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
      {visits.length === 0 ? <p className="mt-2 text-base text-muted-foreground">No visit</p> : (
        <ul className="mt-2 flex flex-col gap-2">
          {[...visits].sort((a, b) => a.check_in.localeCompare(b.check_in)).map((v) => {
            const auto = v.status === 'MANUALLY_CLOSED'
            return (
              <li key={v.id} className="flex min-h-12 flex-wrap items-center gap-x-4 text-base font-bold tabular-nums">
                <span className="inline-flex items-center gap-1 text-[var(--success)]"><SignIn size={20} weight="fill" aria-hidden="true" /><span className="sr-only">In </span>{shortTime(v.check_in)}</span>
                {v.check_out && !auto && <span className="inline-flex items-center gap-1 text-[var(--danger)]"><SignOut size={20} weight="fill" aria-hidden="true" /><span className="sr-only">Out </span>{shortTime(v.check_out)}</span>}
                <span className="ml-auto">{!v.check_out ? 'Inside now' : auto ? 'Did not tap out' : formatDuration(v.check_in, v.check_out)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** One month: the days they came are filled and carry the hour they walked in. Tapping a day shows it underneath. */
function MonthGrid({ month, byDay, today, day, onPick }: { month: string; byDay: Map<string, Visit[]>; today: string; day: string; onPick: (d: string) => void }) {
  const lead = (new Date(`${month}T00:00:00Z`).getUTCDay() + 6) % 7
  const total = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  return (
    <div>
      <div className="mb-2 grid grid-cols-7 gap-1 text-center text-sm font-semibold text-muted-foreground" aria-hidden="true">
        {DAY_NAMES.map((n) => <span key={n}>{n}</span>)}
      </div>
      {/* Always six weeks tall, so changing month never moves what is under it. */}
      <div className="grid min-h-[19.25rem] auto-rows-[3rem] grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: total }, (_, i) => {
          const d = addDays(month, i)
          const came = byDay.get(d)
          const n = came?.length ?? 0
          const first = came && Math.min(...came.map((v) => istParts(v.check_in).minutes))
          return (
            <button
              key={d}
              type="button"
              disabled={d > today}
              aria-pressed={d === day}
              onClick={() => onPick(d)}
              aria-label={`${fmt(d, { day: 'numeric', month: 'long' })}${n ? `, ${n} ${n === 1 ? 'visit' : 'visits'}` : ', no visit'}`}
              className={`flex min-w-0 flex-col items-center justify-center rounded-[var(--radius-sm)] leading-none transition-colors duration-[var(--dur-fast)] disabled:opacity-30 ${n ? 'bg-[var(--success)] text-black' : 'hover:bg-foreground/10'} ${d === day ? 'outline-2 outline-offset-1 outline-foreground' : ''} ${d === today && !n ? 'text-accent' : ''}`}
            >
              <span className="text-base font-bold tabular-nums">{i + 1}</span>
              {first !== undefined && <span className="mt-1 whitespace-nowrap text-xs font-semibold tabular-nums">{n > 1 ? `×${n}` : hour(first)}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** A member's visits, a month at a time: how many, how long and when as a rule, then the calendar with the chosen day under
 *  it. `list` shows the same month as rows. */
export function EntryCalendar({ memberId, mode = 'chart' }: { memberId: string | undefined; mode?: 'chart' | 'list' }) {
  const today = todayIst()
  const [month, setMonth] = useState(monthStart(today))
  const [chosen, setChosen] = useState<string | null>(null)
  const next = addMonths(month, 1)
  const q = useMemberSessions(memberId, istStart(month), istStart(next))
  const visits: Visit[] = q.data ?? []
  const canNext = next <= today
  const go = (m: string) => { setMonth(m); setChosen(null) }
  const swipe = useSwipeStep(() => go(addMonths(month, -1)), canNext ? () => go(next) : null)

  const byDay = new Map<string, Visit[]>()
  for (const v of visits) {
    const d = istParts(v.check_in).date
    byDay.set(d, [...(byDay.get(d) ?? []), v])
  }
  // Opens on the latest day they came this month, so there is something to read at once.
  const day = chosen ?? [...byDay.keys()].sort().at(-1) ?? (month === monthStart(today) ? today : month)

  const done = visits.filter((v) => v.check_out && v.status !== 'MANUALLY_CLOSED')
  const mean = done.reduce((sum, v) => sum + Date.parse(v.check_out!) - Date.parse(v.check_in), 0) / done.length
  const times = visits.map((v) => istParts(v.check_in).minutes).sort((a, b) => a - b)
  const facts = [
    ['Days', String(byDay.size)],
    ['Usual stay', done.length ? formatDuration(new Date(0).toISOString(), new Date(mean).toISOString()).replace(' hr', 'h').replace(' min', 'm') : '–'],
    ['Usual time', times.length ? hour(times[Math.floor(times.length / 2)]) : '–'],
  ]

  return (
    <section aria-label="Visits by month" className="kit-tone-ink kit-card rounded-[var(--radius-lg)] p-4">
      <DateNav unit="month" label={fmt(month, { month: 'long', year: 'numeric' })} onPrev={() => go(addMonths(month, -1))} onNext={() => go(next)} canNext={canNext} className="mb-4 justify-between" />
      {q.isError ? (
        <p role="alert" className="text-base">Couldn’t load visits. <button type="button" onClick={() => q.refetch()} className="min-h-11 underline">Try again</button></p>
      ) : mode === 'chart' ? (
        <div {...swipe} aria-busy={q.isPending}>
          <dl className="mb-4 grid grid-cols-3 gap-2">
            {facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="kit-note text-base">{k}</dt><dd className="text-lg font-extrabold leading-6 tabular-nums">{q.isPending ? '…' : v}</dd></div>)}
          </dl>
          <MonthGrid month={month} byDay={byDay} today={today} day={day} onPick={setChosen} />
          {!q.isPending && <DayVisits day={day} visits={byDay.get(day) ?? []} />}
        </div>
      ) : (
        <QueryList query={q} emptyTitle="No visits this month">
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
      )}
    </section>
  )
}
