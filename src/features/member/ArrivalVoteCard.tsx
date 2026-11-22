import { Figure } from '@/components/shared/Figure'
import { TILE_LABEL } from '@/components/shared/StatTile'
import { CaretDown } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useSetVote, useTodayVote } from './api'

const hhmmFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })

function nextHour(): string {
  const next = new Date(Date.now() + 3_600_000)
  return `${hhmmFmt.format(next).slice(0, 2)}:00`
}

/** Every half hour of the day, as HH:MM. */
const SLOTS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

/** 18:05 becomes { clock: '06:05', meridiem: 'PM' }. */
function display(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  const hh = String(h % 12 || 12).padStart(2, '0')
  const mm = String(m).padStart(2, '0')
  return { hh, mm, clock: `${hh}:${mm}`, meridiem: h >= 12 ? 'PM' : 'AM' }
}

/** The time in big dot digits: hours over minutes on phones (so it can be large), one line on PC. */
function BigTime({ value }: { value: string }) {
  const d = display(value)
  return (
    <span className="font-dot text-[clamp(2.75rem,17vw,4.5rem)] leading-[0.9] lg:text-6xl">
      <span className="block lg:inline">{d.hh}</span>
      <span className="hidden lg:inline">:</span>
      <span className="block lg:inline">{d.mm}</span>
    </span>
  )
}

/** A styled dropdown for the arrival time. The list opens under the button and scrolls to the chosen time. */
export function TimeSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const slots = SLOTS.includes(value) ? SLOTS : [...SLOTS, value].sort()
  const shown = display(value)

  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div ref={box} className="relative mt-3">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Expected arrival time, ${shown.clock} ${shown.meridiem}`}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full flex-col text-left"
      >
        <BigTime value={value} />
        <span className="mt-3 flex items-center justify-between">
          <span className="font-dot text-2xl leading-none">{shown.meridiem}</span>
          <CaretDown size={20} weight="bold" aria-hidden="true" className={`shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <ul role="listbox" aria-label="Arrival time" className="menu-in absolute inset-x-0 top-full z-20 mt-2 max-h-52 overflow-y-auto rounded-2xl border border-white/10 bg-black p-1.5 shadow-[0_12px_32px_rgb(0_0_0/0.5)]">
          {slots.map((t) => {
            const on = t === value
            const d = display(t)
            return (
              <li
                key={t}
                role="option"
                aria-selected={on}
                ref={(el) => { if (on && el) el.scrollIntoView({ block: 'center' }) }}
                onClick={() => { onChange(t); setOpen(false) }}
                className={`flex h-12 cursor-pointer items-center whitespace-nowrap rounded-xl px-3 font-dot text-xl transition-colors duration-200 ${on ? 'bg-accent text-black' : 'text-white hover:bg-white/15'}`}
              >
                {d.clock} {d.meridiem}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export function ArrivalVoteCard() {
  const { data: vote, isPending, isError } = useTodayVote()
  const setVote = useSetVote()
  const [time, setTime] = useState(nextHour)
  const [editing, setEditing] = useState(false)

  if (isPending) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" />
  if (isError) {
    return (
      <section className="tile-hero rounded-[var(--radius-lg)] border p-4">
        <p className="text-sm">Couldn't load today's plan.</p>
      </section>
    )
  }

  const planned = vote?.status === 'PLANNED'

  return (
    <section className="tile-hero flex flex-col rounded-[var(--radius-lg)] bg-accent p-4 text-accent-foreground lg:p-5">
      <p className={TILE_LABEL}>{planned ? "You're coming today" : 'Coming today?'}</p>

      {planned && !editing ? (
        <>
          {/* Same anatomy as every tile: the time sits in the shared number zone, "pm" small beside it in the dot font. */}
          <Figure
            value={display(hhmmFmt.format(new Date(vote.expected_at))).clock.replace(/^0/, '')}
            suffix={<span className="ml-1.5 text-xl opacity-80 lg:text-2xl">{display(hhmmFmt.format(new Date(vote.expected_at))).meridiem.toLowerCase()}</span>}
          />
          <div className="mt-auto flex flex-col gap-2 pt-4">
            <button onClick={() => setEditing(true)} className="h-12 rounded-full bg-black px-4 text-sm font-semibold text-white">Change</button>
            <button
              disabled={setVote.isPending}
              onClick={() => setVote.mutate({ existingId: vote.id, status: 'CANCELLED', time: hhmmFmt.format(new Date(vote.expected_at)) })}
              className="h-12 rounded-full border-2 border-black px-4 text-sm font-semibold"
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <form
          className="flex flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault()
            setVote.mutate({ existingId: vote?.id, status: 'PLANNED', time }, { onSuccess: () => setEditing(false) })
          }}
        >
          <TimeSelect value={time} onChange={setTime} />
          <div className="mt-auto pt-4">
          <button type="submit" disabled={setVote.isPending} className="h-12 w-full rounded-full bg-black px-4 text-sm font-semibold text-white disabled:opacity-50">
            {setVote.isPending ? 'Saving…' : "I'm coming"}
          </button>
          </div>
        </form>
      )}

      {setVote.isError && <p role="alert" className="mt-2 text-xs">Couldn't save. Try again.</p>}
    </section>
  )
}
