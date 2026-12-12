import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { useState } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { CompactRow, ListCard } from '@/components/shared/ListCard'
import { OpensHere } from '@/components/shared/OpensHere'
import { shortDate } from '@/lib/short'
import { actionError } from '../staff/staff-api'
import { useClosureActions, useClosures } from './closures-api'
import { isoWeekday, useClosedWeekdays } from '@/features/public/api'
import { useSavePublicProfile } from './api'
import { DAY_NAMES, todayIst } from './ist'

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
      <h2 id="weekly-closed" className="text-lg font-extrabold">Closed every week</h2>
      <p className="mb-3 text-sm text-muted-foreground">Staff are not due in on these days and members’ streaks skip them.</p>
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

/** Holidays and closed days. Tap a day to mark it closed or open again. Trainers' schedules skip closed days. */
export default function ClosuresPage() {
  const today = todayIst()
  const [ym, setYm] = useState(() => ({ y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }))
  const [picked, setPicked] = useState<string | null>(null)
  const [reason, setReason] = useState('')

  const days = new Date(Date.UTC(ym.y, ym.m + 1, 0)).getUTCDate()
  const lead = (new Date(Date.UTC(ym.y, ym.m, 1)).getUTCDay() + 6) % 7
  const from = iso(ym.y, ym.m, 1)
  const to = iso(ym.y, ym.m, days)
  const closures = useClosures(from, to)
  const { mark, unmark } = useClosureActions()
  const closed = closures.data ?? new Map<string, string | null>()
  const err = mark.error ?? unmark.error
  const weeklyClosed = useClosedWeekdays()

  const move = (n: number) => {
    setPicked(null)
    setYm(({ y, m }) => ({ y: m + n < 0 ? y - 1 : m + n > 11 ? y + 1 : y, m: (m + n + 12) % 12 }))
  }
  const pick = (d: string) => {
    setPicked(d)
    setReason(closed.get(d) ?? '')
    mark.reset()
    unmark.reset()
  }

  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Holidays / closed days</h1>
      <WeeklyClosed />

      <section aria-label="Calendar" className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" aria-label="Previous month" onClick={() => move(-1)} className="grid size-11 place-items-center rounded-full hover:bg-foreground/10"><CaretLeft size={20} aria-hidden="true" /></button>
          <h2 className="text-lg font-extrabold">{monthFmt.format(new Date(Date.UTC(ym.y, ym.m, 1)))}</h2>
          <button type="button" aria-label="Next month" onClick={() => move(1)} className="grid size-11 place-items-center rounded-full hover:bg-foreground/10"><CaretRight size={20} aria-hidden="true" /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center">
          {DAY_NAMES.map((d) => <span key={d} className="pb-1 text-xs text-muted-foreground">{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
          {Array.from({ length: days }, (_, i) => {
            const d = iso(ym.y, ym.m, i + 1)
            const isClosed = closed.has(d)
            const weekly = weeklyClosed.has(isoWeekday(d))
            const on = picked === d
            return (
              <button
                key={d}
                type="button"
                onClick={() => pick(d)}
                aria-pressed={on}
                aria-label={`${dayFmt.format(utc(d))}${isClosed ? ', closed' : weekly ? ', closed every week' : ''}`}
                className={`flex aspect-square min-h-11 flex-col items-center justify-center rounded-md text-base font-semibold tabular-nums leading-none transition-colors ${
                  isClosed ? 'bg-[var(--danger)] text-black' : weekly ? 'bg-transparent text-muted-foreground line-through decoration-1' : 'bg-secondary hover:bg-foreground/10'
                } ${on ? 'ring-2 ring-foreground' : ''} ${d === today ? 'underline underline-offset-4' : ''}`}
              >
                {i + 1}
              </button>
            )
          })}
        </div>
        {closures.isError && <p role="alert" className="mt-3 text-sm">Couldn&apos;t load closed days. <button onClick={() => closures.refetch()} className="underline">Try again</button></p>}
      </section>

      {picked && (
        <OpensHere><section aria-label="Selected day" className="mb-4 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
          <h2 className="text-lg font-extrabold">{dayFmt.format(utc(picked))}</h2>
          <p className="mb-3 text-sm text-muted-foreground">{closed.has(picked) ? 'The gym is closed on this day.' : 'The gym is open on this day.'}</p>
          <input aria-label="Reason (optional)" placeholder="Reason, for example Diwali (optional)" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} className="mb-3 h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-4 text-base" />
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={mark.isPending} onClick={() => mark.mutate({ date: picked, reason })} className={primaryBtn}>
              {closed.has(picked) ? 'Save reason' : 'Mark closed'}
            </button>
            {closed.has(picked) && (
              <button type="button" disabled={unmark.isPending} onClick={() => unmark.mutate(picked, { onSuccess: () => setReason('') })} className="h-12 rounded-full border px-6 text-base font-medium">
                Open again
              </button>
            )}
          </div>
          {err && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{actionError(err, "Couldn't save. Try again.")}</p>}
        </section></OpensHere>
      )}

      <ListCard title="Closed this month" empty={closed.size === 0 ? 'No closed days' : undefined}>
        {[...closed.entries()].map(([d, r]) => (
          <button key={d} type="button" onClick={() => pick(d)} className="block w-full text-left">
            <CompactRow title={`${new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })} ${shortDate(d)}`} meta={r ?? undefined} />
          </button>
        ))}
      </ListCard>
    </>
  )
}
