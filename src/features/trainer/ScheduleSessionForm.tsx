import { useLayoutEffect, useRef, useState } from 'react'
import { CalendarMonth, calendarKeys } from '@/components/shared/DateInput'
import { primaryBtn } from '@/components/shared/Field'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { addDays, todayIst } from '@/features/owner/ist'
import { ClientPicker } from './ClientPicker'
import { stillNeeded } from './sessions'
import { useGymClosures, useMyClients, useScheduleSessions, type ScheduleResult } from './trainer-api'
import { Spinner } from '@/components/ui/spinner'
import { btn, tagCls } from '@/components/shared/styles'

// Half hours from 5 AM to 10 PM.
const TIMES = Array.from({ length: 35 }, (_, i) => {
  const h = 5 + Math.floor(i / 2)
  const m = i % 2 ? '30' : '00'
  return { h, v: `${String(h).padStart(2, '0')}:${m}`, s: `${h % 12 || 12}:${m}`, l: `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}` }
})
// Times are shown one part of the day at a time, so there is no long list to scroll.
type Part = 'morning' | 'afternoon' | 'evening'
const PARTS: { id: Part; label: string }[] = [{ id: 'morning', label: 'Morning' }, { id: 'afternoon', label: 'Afternoon' }, { id: 'evening', label: 'Evening' }]
const partOf = (h: number): Part => (h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening')
const chip = 'min-h-11 rounded-full border px-2 text-base font-semibold tabular-nums aria-checked:border-transparent aria-checked:bg-accent aria-checked:text-accent-foreground'
// The booking function refuses days more than 60 ahead.
const AHEAD = 60
const LENGTHS = [30, 45, 60, 90]
const RESULT: Record<ScheduleResult, string> = {
  BOOKED: 'Booked', CLOSED: 'Gym closed', CLASH: 'Already booked', PAST: 'Past', TOO_FAR: 'Too far ahead', ENDED: 'After training ends',
}
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Schedule a Session: pick a client, a time and a length, then tap the days on the calendar. One button books them all. */
export function ScheduleSessionForm({ memberId = '', onClose }: { /** Opened from this client. */ memberId?: string; onClose?: () => void }) {
  const clients = useMyClients()
  const schedule = useScheduleSessions()
  const [today] = useState(todayIst)
  const closures = useGymClosures(today, addDays(today, AHEAD))
  const [who, setWho] = useState(memberId)
  const [time, setTime] = useState('')
  const [part, setPart] = useState<Part>(() => partOf(Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(new Date()))))
  const [minutes, setMinutes] = useState(60)
  const [days, setDays] = useState<Set<string>>(new Set())
  const [focus, setFocus] = useState(today)
  const calendar = useRef<HTMLDivElement>(null)
  // Arrow keys move the focused day.
  useLayoutEffect(() => {
    if (calendar.current?.contains(document.activeElement)) calendar.current.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus()
  }, [focus])

  const list = clients.data ?? []
  const client = list.length === 1 ? list[0] : list.find((c) => c.member_user_id === who)
  const chosen = client?.link_id ?? ''
  const missing = stillNeeded(!!chosen, !!time, days.size)
  const ready = !missing
  const reset = () => { schedule.reset(); setDays(new Set()) }
  const closed = closures.data ?? new Map<string, string | null>()
  const toggle = (d: string) => {
    if (d < today || d > addDays(today, AHEAD) || closed.has(d)) return
    setFocus(d)
    const next = new Set(days)
    if (!next.delete(d)) next.add(d)
    setDays(next)
  }
  const closedThisMonth = [...closed].filter(([d]) => d.startsWith(focus.slice(0, 7)))

  if (schedule.data) {
    const booked = schedule.data.filter((r) => r.result === 'BOOKED').length
    return (
      <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4">
        <h2 className="text-lg font-extrabold leading-none">{booked === 1 ? '1 session booked' : `${booked} sessions booked`}</h2>
        <ul className="divide-y divide-dashed divide-border">
          {schedule.data.map((r) => (
            <li key={r.day} className="flex items-center justify-between py-3">
              <span className="font-semibold">{dayFmt.format(new Date(`${r.day}T00:00:00Z`))}</span>
              <span className={tagCls(r.result === 'BOOKED' ? 'good' : 'neutral')}>{RESULT[r.result] ?? r.result}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={reset} className={primaryBtn}>Schedule more</button>
        {onClose && <button type="button" onClick={onClose} className={btn('secondary', 'lg')}>Close</button>}
      </div>
    )
  }

  if (clients.isSuccess && list.length === 0) {
    return <p className="rounded-[var(--radius-lg)] border border-dashed p-6 text-sm text-muted-foreground">No clients yet</p>
  }

  return (
    // No field is focused on opening: the first ones are a search over faces and the calendar, and a keyboard would cover both.
    <form
      data-no-autofocus
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) schedule.mutate({ linkId: chosen, days: [...days].sort(), start: time, minutes })
      }}
    >
      {clients.isPending ? <p role="status" className="flex items-center gap-2 text-base"><Spinner />Loading clients…</p>
        : clients.isError ? <p role="alert" className="text-base">Couldn’t load your clients. <button type="button" onClick={() => void clients.refetch()} className="min-h-11 underline">Try again</button></p>
        : <ClientPicker clients={list} value={client?.member_user_id ?? ''} onPick={setWho} />}
      <div className="flex flex-col gap-2">
        <span id="len-l" className="text-base text-muted-foreground">Length</span>
        <div role="radiogroup" aria-labelledby="len-l" className="grid grid-cols-4 gap-2">
          {LENGTHS.map((m) => <button key={m} type="button" role="radio" aria-checked={minutes === m} onClick={() => setMinutes(m)} className={chip}>{m} min</button>)}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span id="time-l" className="text-base text-muted-foreground">Start time{time && `: ${TIMES.find((t) => t.v === time)?.l}`}</span>
        <FilterTabs label="Part of the day" value={part} onChange={setPart} tabs={PARTS} />
        <div role="radiogroup" aria-labelledby="time-l" className="grid grid-cols-4 gap-2">
          {TIMES.filter((t) => partOf(t.h) === part).map((t) => (
            <button key={t.v} type="button" role="radio" aria-checked={time === t.v} aria-label={t.l} onClick={() => setTime(t.v)} className={chip}>{t.s}</button>
          ))}
        </div>
      </div>

      <div ref={calendar} className="odl-date-range-picker odl-date-picker [&_.is-closed]:line-through [&_.is-closed]:opacity-40" style={{ boxShadow: 'none' }} onKeyDown={calendarKeys(focus, setFocus, () => {})}>
        <div className="odl-main">
          <CalendarMonth focus={focus} setFocus={setFocus} min={today} max={addDays(today, AHEAD)} onPick={toggle}
            classOf={(d) => (days.has(d) ? 'is-start is-end' : closed.has(d) ? 'is-closed' : '')} describe={(d) => (closed.has(d) ? 'gym closed' : undefined)} />
        </div>
      </div>
      {closedThisMonth.length > 0 && (
        <ul className="text-sm text-muted-foreground">
          {closedThisMonth.map(([d, reason]) => <li key={d}>{dayFmt.format(new Date(`${d}T00:00:00Z`))}: gym closed{reason ? `, ${reason}` : ''}</li>)}
        </ul>
      )}

      {schedule.isError && <p role="alert" className="text-sm text-[var(--danger)]">{schedule.error.message || 'Couldn’t book. Try again.'}</p>}
      <button type="submit" disabled={!ready || schedule.isPending} className={primaryBtn}>
        {schedule.isPending ? <><Spinner />Booking…</> : days.size === 0 ? 'Book' : days.size === 1 ? 'Book 1 session' : `Book ${days.size} sessions`}
      </button>
      {missing && <p aria-live="polite" className="text-base text-muted-foreground">{missing}</p>}
    </form>
  )
}
