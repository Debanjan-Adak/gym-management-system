import { useState } from 'react'
import { CalendarMonth } from '@/components/shared/DateInput'
import { Field, primaryBtn, buttonRow } from '@/components/shared/Field'
import { CompactRow, ListCard } from '@/components/shared/ListCard'
import { OpensHere } from '@/components/shared/OpensHere'
import { shortDate } from '@/lib/short'
import { actionError } from '../staff/staff-api'
import { useClosureActions, useClosures } from './closures-api'
import { isoWeekday, useClosedWeekdays } from '@/features/public/api'
import { useSavePublicProfile } from './api'
import { todayIst } from './ist'

const monthFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`
const utc = (d: string) => new Date(`${d}T00:00:00Z`)

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** The days the gym is closed every week. Staff are never due on them, and they never break a member's streak. */
function WeeklyClosed() {
  const current = useClosedWeekdays()
  const save = useSavePublicProfile()
  const toggle = (w: number) => {
    const next = new Set(current)
    if (next.has(w)) next.delete(w)
    else next.add(w)
    save.mutate({ closed_weekdays: [...next].sort() })
  }
  return (
    <section aria-labelledby="weekly-closed" className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
      <h2 id="weekly-closed" className="mb-3 text-lg font-extrabold">Closed every week</h2>
      <div className="flex flex-wrap gap-2">
        {WEEK.map((name, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={current.has(i + 1)}
            disabled={save.isPending}
            onClick={() => toggle(i + 1)}
            className="min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors hover:bg-foreground/10 aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background disabled:opacity-60"
          >
            {name}
          </button>
        ))}
      </div>
      {save.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn’t save. Try again.</p>}
    </section>
  )
}

/** Holidays and closed days, on the date-range-picker calendar. Tap a day to choose it; tap a later day to choose
 *  the run between (a holiday over several days), then mark them closed or open again together. */
export default function ClosuresPage() {
  const today = todayIst()
  const [focus, setFocus] = useState(today)
  const [start, setStart] = useState<string | null>(null)
  const [end, setEnd] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [reason, setReason] = useState('')

  const [y, m] = focus.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const closures = useClosures(iso(y, m - 1, 1), iso(y, m - 1, last))
  const { mark, unmark } = useClosureActions()
  const closed = closures.data ?? new Map<string, string | null>()
  const err = mark.error ?? unmark.error
  const weeklyClosed = useClosedWeekdays()

  const days: string[] = []
  if (start) for (let d = start; d <= (end ?? start); d = iso(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8)) + 1)) days.push(d)
  const closedIn = days.filter((d) => closed.has(d))

  const clear = () => { setStart(null); setEnd(null); setReason('') }
  const pick = (d: string) => {
    mark.reset(); unmark.reset()
    if (start && !end && d > start) { setEnd(d); return }
    setStart(d); setEnd(null); setReason(closed.get(d) ?? '')
  }
  const move = (d: string) => { setFocus(d); if (d.slice(0, 7) !== focus.slice(0, 7)) setHover(null) }
  const reach = end ?? (start && hover && hover > start ? hover : start)
  const classOf = (d: string) => {
    const c = [closed.has(d) ? 'is-closed' : weeklyClosed.has(isoWeekday(d)) ? 'is-weekly' : '']
    if (start && d === start) c.push('is-start', reach && reach !== start ? 'has-end' : '')
    if (start && reach && d === reach) c.push('is-end', reach !== start ? 'has-start' : '')
    if (start && reach && d > start && d < reach) c.push('is-range')
    return c.join(' ')
  }
  const title = start && end ? `${dayFmt.format(utc(start))} to ${dayFmt.format(utc(end))}` : start ? dayFmt.format(utc(start)) : ''

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Holidays / closed days</h1>
      <WeeklyClosed />

      <div className="grid gap-4 md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] md:items-start">
        <section aria-label="Calendar" className="odl-date-range-picker odl-date-picker odl-closures">
          <div className="odl-main">
            <CalendarMonth
              focus={focus}
              setFocus={move}
              classOf={classOf}
              onPick={pick}
              onHover={start && !end ? setHover : undefined}
              describe={(d) => (closed.has(d) ? `closed${closed.get(d) ? `, ${closed.get(d)}` : ''}` : weeklyClosed.has(isoWeekday(d)) ? 'closed every week' : undefined)}
            />
          </div>
          <footer>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground" aria-label="Key">
              <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-[4px] bg-[color-mix(in_oklab,var(--danger)_30%,transparent)] ring-1 ring-[var(--danger)]" />Closed</li>
              <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="text-xs line-through">12</span>Closed every week</li>
              <li className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-[4px] bg-accent" />Chosen</li>
            </ul>
          </footer>
          {closures.isError && <p role="alert" className="px-4 pb-4 text-sm">Couldn&apos;t load closed days. <button onClick={() => closures.refetch()} className="underline">Try again</button></p>}
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          {start ? (
            <OpensHere><section aria-label="Chosen days" className="rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
              <h2 className="text-lg font-extrabold">{title}</h2>
              <p className="mb-3 text-sm text-muted-foreground">
                {days.length > 1
                  ? `${days.length} days · ${closedIn.length ? `${closedIn.length} already closed` : 'all open'}`
                  : closed.has(start) ? 'The gym is closed on this day.' : end === null ? 'The gym is open on this day. Tap a later day to choose several.' : 'The gym is open on this day.'}
              </p>
              <div className="mb-3">
                <Field label="Reason (optional)" name="closure-reason" placeholder="For example Diwali" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
              <div className={buttonRow}>
                <button type="button" disabled={mark.isPending} onClick={() => mark.mutate({ dates: days, reason }, { onSuccess: clear })} className={primaryBtn}>
                  {closedIn.length === days.length ? 'Save reason' : days.length > 1 ? `Close ${days.length} days` : 'Mark closed'}
                </button>
                {closedIn.length > 0 && (
                  <button type="button" disabled={unmark.isPending} onClick={() => unmark.mutate(closedIn, { onSuccess: clear })} className="h-12 rounded-full border px-6 text-base font-medium">
                    {closedIn.length > 1 ? `Open ${closedIn.length} days again` : 'Open again'}
                  </button>
                )}
              </div>
              {err && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{actionError(err, "Couldn't save. Try again.")}</p>}
            </section></OpensHere>
          ) : null}

          <ListCard title={`Closed in ${monthFmt.format(utc(focus.slice(0, 8) + '01'))}`} empty={closed.size === 0 ? 'No closed days' : undefined}>
            {[...closed.entries()].map(([d, r]) => (
              <button key={d} type="button" onClick={() => pick(d)} className="block w-full text-left">
                <CompactRow title={`${new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })} ${shortDate(d)}`} meta={r ?? undefined} />
              </button>
            ))}
          </ListCard>
        </div>
      </div>
    </>
  )
}
