import { useState } from 'react'
import { addDays, clock12, DAY_LETTERS, istParts, todayIst } from './ist'

export type Visit = { id: string; check_in: string; check_out: string | null }

const FIRST_HOUR = 5
const LAST_HOUR = 23
const HOUR_H = 36 // px per hour
const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR + 1 }, (_, i) => FIRST_HOUR + i)
const label = (h: number) => `${h % 12 || 12}${h < 12 ? 'A' : 'P'}`

/** A week, Monday to Sunday, one column per day. Each visit is a block placed at its time of day,
 *  like a calendar app, so several visits in one day show as several blocks. */
export function WeekCalendar({ weekStart, visits, onPrev, onNext, canNext }: {
  weekStart: string; visits: Visit[]; onPrev: () => void; onNext: () => void; canNext: boolean
}) {
  const [today] = useState(todayIst)
  const [nowMinutes] = useState(() => istParts(new Date().toISOString()).minutes)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
  const byDay = new Map<string, { id: string; start: number; end: number; open: boolean }[]>()
  for (const v of visits) {
    const a = istParts(v.check_in)
    const end = v.check_out ? istParts(v.check_out) : null
    // A visit that runs past midnight is cut at the end of its first day.
    const endMin = end && end.date === a.date ? end.minutes : end ? 24 * 60 : nowMinutes
    const list = byDay.get(a.date) ?? []
    list.push({ id: v.id, start: a.minutes, end: Math.max(endMin, a.minutes + 15), open: !v.check_out })
    byDay.set(a.date, list)
  }

  const range = `${new Date(`${weekStart}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })} to ${new Date(`${addDays(weekStart, 6)}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`

  return (
    <section aria-label="Weekly visits" className="rounded-[var(--radius-lg)] border bg-card p-3 lg:p-5">
      <div className="flex items-center justify-between gap-2 lg:mb-3">
        <button type="button" onClick={onPrev} aria-label="Previous week" className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10">Earlier</button>
        <p className="tabular-nums">{range}</p>
        <button type="button" onClick={onNext} disabled={!canNext} aria-label="Next week" className="h-10 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-40">Later</button>
      </div>

      {/* The hour grid needs PC width; on phones the visit list under it carries the week. */}
      <div className="hidden grid-cols-[1.75rem_repeat(7,minmax(0,1fr))] gap-x-px lg:grid">
        <div />
        {days.map((d, i) => {
          const n = byDay.get(d)?.length ?? 0
          return (
            <div key={d} className={`pb-2 text-center ${d === today ? 'text-accent' : ''}`}>
              <p className="text-xs text-muted-foreground">{DAY_LETTERS[i]}</p>
              <p className="font-dot text-xl leading-none">{Number(d.slice(8))}</p>
              {n > 1 && <p className="mt-1 text-xs font-semibold leading-none text-accent">x{n}</p>}
            </div>
          )
        })}

        <div className="relative" style={{ height: hours.length * HOUR_H }} aria-hidden="true">
          {hours.map((h, i) => (
            <span key={h} className="absolute right-1 -translate-y-1/2 text-xs leading-none text-muted-foreground tabular-nums" style={{ top: i * HOUR_H }}>{label(h)}</span>
          ))}
        </div>
        {days.map((d) => (
          <div key={d} className="relative border-l border-dashed border-border" style={{ height: hours.length * HOUR_H }}>
            {hours.map((h, i) => (
              <div key={h} className="absolute inset-x-0 border-t border-dashed border-border/60" style={{ top: i * HOUR_H }} />
            ))}
            {(byDay.get(d) ?? []).map((b) => {
              const top = ((Math.max(b.start, FIRST_HOUR * 60) - FIRST_HOUR * 60) / 60) * HOUR_H
              const height = Math.max(((Math.min(b.end, (LAST_HOUR + 1) * 60) - Math.max(b.start, FIRST_HOUR * 60)) / 60) * HOUR_H, 6)
              return (
                <div
                  key={b.id}
                  title={`${clock12(b.start)} to ${b.open ? 'now' : clock12(b.end)}`}
                  className={`absolute inset-x-0.5 overflow-hidden rounded-md px-0.5 text-xs font-medium leading-tight text-black ${b.open ? 'bg-[var(--success)]' : 'bg-accent'}`}
                  style={{ top, height }}
                >
                  {height >= 16 ? clock12(b.start).replace(' ', '') : null}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}
