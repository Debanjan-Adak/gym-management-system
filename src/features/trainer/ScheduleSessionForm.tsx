import { useLayoutEffect, useRef, useState } from 'react'
import { CalendarMonth, calendarKeys } from '@/components/shared/DateInput'
import { primaryBtn } from '@/components/shared/Field'
import { Select } from '@/components/shared/Select'
import { addDays, todayIst } from '@/features/owner/ist'
import { useGymClosures, useMyClients, useScheduleSessions, type ScheduleResult } from './trainer-api'
import { Spinner } from '@/components/ui/spinner'

// Half hours from 5 AM to 10 PM.
const TIMES = Array.from({ length: 35 }, (_, i) => {
  const h = 5 + Math.floor(i / 2)
  const m = i % 2 ? '30' : '00'
  return { v: `${String(h).padStart(2, '0')}:${m}`, l: `${h % 12 || 12}${i % 2 ? ':30' : ''} ${h < 12 ? 'AM' : 'PM'}` }
})
const field = 'h-12 w-full px-4 text-base'
// The booking function refuses days more than 60 ahead.
const AHEAD = 60
const LENGTHS = [30, 45, 60, 90]
const RESULT: Record<ScheduleResult, string> = {
  BOOKED: 'Booked', CLOSED: 'Gym closed', CLASH: 'Already booked', PAST: 'Past', TOO_FAR: 'Too far ahead', ENDED: 'After training ends',
}
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Schedule a Session: pick a client, a time and a length, then tap the days on the calendar. One button books them all. */
export function ScheduleSessionForm({ onClose }: { onClose?: () => void }) {
  const clients = useMyClients()
  const schedule = useScheduleSessions()
  const [today] = useState(todayIst)
  const closures = useGymClosures(today, addDays(today, AHEAD))
  const [linkId, setLinkId] = useState('')
  const [time, setTime] = useState('')
  const [minutes, setMinutes] = useState(60)
  const [days, setDays] = useState<Set<string>>(new Set())
  const [focus, setFocus] = useState(today)
  const calendar = useRef<HTMLDivElement>(null)
  // Arrow keys move the focused day.
  useLayoutEffect(() => {
    if (calendar.current?.contains(document.activeElement)) calendar.current.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus()
  }, [focus])

  const list = clients.data ?? []
  const chosen = list.length === 1 ? list[0].link_id : linkId
  const ready = !!chosen && !!time && days.size > 0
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
              <span className={`rounded-full px-3 py-1 text-xs font-medium ${r.result === 'BOOKED' ? 'bg-accent text-accent-foreground' : 'bg-secondary'}`}>{RESULT[r.result] ?? r.result}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={reset} className={primaryBtn}>Schedule more</button>
        {onClose && <button type="button" onClick={onClose} className="h-12 rounded-full border px-6 text-base font-medium">Close</button>}
      </div>
    )
  }

  if (clients.isSuccess && list.length === 0) {
    return <p className="rounded-[var(--radius-lg)] border border-dashed p-6 text-sm text-muted-foreground">No clients yet. The owner or front desk assigns clients to you.</p>
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) schedule.mutate({ linkId: chosen, days: [...days].sort(), start: time, minutes })
      }}
    >
      <label className="flex flex-col gap-2 text-sm">
        Client
        <Select value={chosen} onChange={(e) => setLinkId(e.target.value)} className={field}>
          <option value="">Choose a client</option>
          {list.map((c) => <option key={c.link_id} value={c.link_id}>{c.full_name ?? c.email ?? 'Client'}</option>)}
        </Select>
      </label>
      <div className="grid grid-cols-2 gap-4">
        <label className="flex flex-col gap-2 text-sm">
          Start time
          <Select value={time} onChange={(e) => setTime(e.target.value)} className={field}>
            <option value="">Choose a time</option>
            {TIMES.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
          </Select>
        </label>
        <label className="flex flex-col gap-2 text-sm">
          Length
          <Select value={String(minutes)} onChange={(e) => setMinutes(Number(e.target.value))} className={field}>
            {LENGTHS.map((m) => <option key={m} value={m}>{m} min</option>)}
          </Select>
        </label>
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

      {schedule.isError && <p role="alert" className="text-sm text-[var(--danger)]">{schedule.error.message || "Couldn't book. Try again."}</p>}
      <button type="submit" disabled={!ready || schedule.isPending} className={primaryBtn}>
        {schedule.isPending ? <><Spinner />Booking…</> : days.size === 0 ? 'Pick the days' : days.size === 1 ? 'Schedule 1 session' : `Schedule ${days.size} sessions`}
      </button>
    </form>
  )
}
