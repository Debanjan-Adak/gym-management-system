import { useState, type ReactNode } from 'react'
import { primaryBtn } from '@/components/shared/Field'
import { Avatar } from '@/components/shared/ListCard'
import { addDays, todayIst } from '@/features/owner/ist'
import { DayPicker } from './DayPicker'
import { useGymClosures, useMyClients, useScheduleSessions, type ScheduleResult } from './trainer-api'
import { Spinner } from '@/components/ui/spinner'

const TIMES = [
  { v: '06:00', l: '6 AM' }, { v: '07:00', l: '7 AM' }, { v: '08:00', l: '8 AM' }, { v: '09:00', l: '9 AM' },
  { v: '17:00', l: '5 PM' }, { v: '18:00', l: '6 PM' }, { v: '19:00', l: '7 PM' },
]
const LENGTHS = [30, 45, 60, 90]
const RESULT: Record<ScheduleResult, string> = {
  BOOKED: 'Booked', CLOSED: 'Gym closed', CLASH: 'Already booked', PAST: 'Past', TOO_FAR: 'Too far ahead', ENDED: 'After training ends',
}
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

const chip = (on: boolean) =>
  `h-12 min-w-16 rounded-full border px-4 text-base font-semibold transition-colors duration-[var(--dur)] ${on ? 'border-accent bg-accent text-accent-foreground' : 'hover:bg-foreground/10'}`

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="flex items-center gap-3 text-lg font-extrabold">
        <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-secondary text-sm font-semibold leading-none">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  )
}

/** Schedule a Session: pick a client, a time and a length, then tap the days. One button books them all. */
export function ScheduleSessionForm({ onClose }: { onClose?: () => void }) {
  const clients = useMyClients()
  const schedule = useScheduleSessions()
  const [today] = useState(todayIst)
  const closures = useGymClosures(today, addDays(today, 14))
  const [linkId, setLinkId] = useState('')
  const [time, setTime] = useState('')
  const [other, setOther] = useState(false)
  const [minutes, setMinutes] = useState(60)
  const [days, setDays] = useState<Set<string>>(new Set())

  const list = clients.data ?? []
  const chosen = list.length === 1 ? list[0].link_id : linkId
  const ready = !!chosen && /^\d{2}:\d{2}$/.test(time) && days.size > 0
  const reset = () => { schedule.reset(); setDays(new Set()) }

  if (schedule.data) {
    const booked = schedule.data.filter((r) => r.result === 'BOOKED').length
    return (
      <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5">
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
      className="flex flex-col gap-6 rounded-[var(--radius-lg)] border bg-card p-4 lg:p-5"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready) schedule.mutate({ linkId: chosen, days: [...days].sort(), start: time, minutes })
      }}
    >
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold leading-none">Schedule a Session</h2>
        {onClose && <button type="button" onClick={onClose} className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Cancel</button>}
      </div>

      <Step n={1} title="Who?">
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
          {list.map((c) => {
            const on = chosen === c.link_id
            const name = c.full_name ?? c.email ?? 'Client'
            return (
              <button
                key={c.link_id}
                type="button"
                aria-pressed={on}
                onClick={() => setLinkId(c.link_id)}
                className={`flex min-h-16 items-center gap-3 rounded-[var(--radius-md)] border p-3 text-left font-semibold transition-colors duration-[var(--dur)] ${on ? 'border-accent bg-accent text-accent-foreground' : 'bg-background hover:bg-foreground/10'}`}
              >
                <Avatar name={name} />
                <span className="min-w-0 break-words">{name}</span>
              </button>
            )
          })}
        </div>
      </Step>

      <Step n={2} title="What time?">
        <div className="flex flex-wrap gap-2">
          {TIMES.map((t) => (
            <button key={t.v} type="button" aria-pressed={!other && time === t.v} onClick={() => { setOther(false); setTime(t.v) }} className={chip(!other && time === t.v)}>{t.l}</button>
          ))}
          <button type="button" aria-pressed={other} onClick={() => { setOther(true); setTime('') }} className={chip(other)}>Other</button>
        </div>
        {other && (
          <input
            aria-label="Start time"
            type="time"
            step={900}
            value={time}
            onChange={(e) => setTime(e.target.value.slice(0, 5))}
            className="h-12 w-40 rounded-full border border-[var(--border-strong)] bg-background px-5 text-base"
          />
        )}
        <p className="text-sm font-semibold text-muted-foreground">How long?</p>
        <div className="flex flex-wrap gap-2">
          {LENGTHS.map((m) => (
            <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={chip(minutes === m)}>{m} min</button>
          ))}
        </div>
      </Step>

      <Step n={3} title="Which days?">
        <DayPicker today={today} selected={days} onChange={setDays} closures={closures.data ?? new Map()} />
      </Step>

      {schedule.isError && <p role="alert" className="text-sm text-[var(--danger)]">{schedule.error.message || "Couldn't book. Try again."}</p>}
      <button type="submit" disabled={!ready || schedule.isPending} className={primaryBtn}>
        {schedule.isPending ? <><Spinner />Booking…</> : days.size === 1 ? 'Schedule 1 session' : `Schedule ${days.size} sessions`}
      </button>
    </form>
  )
}
