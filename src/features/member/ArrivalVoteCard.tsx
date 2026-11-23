import { TILE_LABEL } from '@/components/shared/StatTile'
import WheelPicker, { type WheelColumn } from '@/components/ui/wheel-picker'
import { X } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useSetVote, useTodayVote } from './api'

const hhmmFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })

/** 18:05 becomes { hh: '06', mm: '05', clock: '6:05', meridiem: 'pm' }. */
function display(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  const mm = String(m).padStart(2, '0')
  return { hh: String(h % 12 || 12).padStart(2, '0'), mm, clock: `${h % 12 || 12}:${mm}`, meridiem: h >= 12 ? 'pm' : 'am' }
}

/** Hour, minute (5-minute steps) and am/pm drums. Values are plain strings so they map straight to HH:MM. */
const COLUMNS: WheelColumn[] = [
  { id: 'hour', label: 'Hour', loop: true, className: 'w-20', options: Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })) },
  { id: 'minute', label: 'Minutes', loop: true, className: 'w-20', options: Array.from({ length: 12 }, (_, i) => ({ value: String(i * 5).padStart(2, '0'), label: String(i * 5).padStart(2, '0') })) },
  { id: 'period', label: 'am or pm', className: 'w-20', options: [{ value: 'am', label: 'am' }, { value: 'pm', label: 'pm' }] },
]

function toWheel(hhmm: string): Record<string, string> {
  const [h, m] = hhmm.split(':').map(Number)
  return { hour: String(h % 12 || 12), minute: String((Math.round(m / 5) * 5) % 60).padStart(2, '0'), period: h >= 12 ? 'pm' : 'am' }
}

function fromWheel(v: Record<string, string>): string {
  const h = (Number(v.hour) % 12) + (v.period === 'pm' ? 12 : 0)
  return `${String(h).padStart(2, '0')}:${v.minute}`
}

/** The next whole hour in IST, the suggested time for a new plan. */
function nextHour(): string {
  return `${hhmmFmt.format(new Date(Date.now() + 3_600_000)).slice(0, 2)}:00`
}

/**
 * The arrival time picker, over the page (not a new page): a sheet from the bottom on phones, a centered panel on PC.
 * Native <dialog> gives the top layer, focus trap and Escape for free.
 */
function ArrivalSheet({ open, onClose, saved, voteId }: { open: boolean; onClose: () => void; saved?: string; voteId?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const setVote = useSetVote()
  const [time, setTime] = useState(saved ?? nextHour())

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      setTime(saved ?? nextHour())
      setVote.reset()
      d.showModal()
    }
    if (!open && d.open) d.close()
  }, [open])

  const save = (status: 'PLANNED' | 'CANCELLED', t: string) =>
    setVote.mutate({ existingId: voteId, status, time: t }, { onSuccess: onClose })

  const shown = display(time)
  const unchanged = saved != null && time === saved
  // Today only: a time that has already gone cannot be planned (the saved one can still be kept or cancelled).
  const now = hhmmFmt.format(new Date())
  const past = !unchanged && time <= now
  const dayOver = now >= '23:55'

  return (
    <dialog
      ref={ref}
      aria-labelledby="arrival-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="sheet fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full overflow-hidden max-w-none rounded-t-[var(--radius-lg)] border bg-background p-0 text-foreground lg:inset-0 lg:m-auto lg:max-w-md lg:rounded-[var(--radius-lg)]"
    >
      <div className="flex max-h-[85dvh] flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 lg:p-6">
        <span aria-hidden="true" className="mx-auto mb-2 h-1 w-10 rounded-full bg-foreground/25 lg:hidden" />
        <div className="flex items-center justify-between gap-3">
          <h2 id="arrival-title" className="font-heading text-2xl font-black">{saved ? 'Change your time' : 'When are you coming?'}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="-mr-2 grid size-12 shrink-0 place-items-center rounded-full hover:bg-foreground/10">
            <X size={22} weight="bold" aria-hidden="true" />
          </button>
        </div>

        {dayOver && !saved ? (
          <p className="py-8 text-sm text-muted-foreground">No times left today. Plan tomorrow’s visit tomorrow.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted-foreground">Others see only how many are coming each hour, never who.</p>
            <WheelPicker
              label="Arrival time"
              columns={COLUMNS}
              value={toWheel(time)}
              onValueChange={(v) => setTime(fromWheel(v))}
              className="mt-4 border-0 bg-transparent"
            />
            <p className="mt-2 min-h-5 text-sm text-[var(--danger)]" aria-live="polite">{past ? 'That time has passed. Pick a later one.' : ''}</p>
            <div className="mt-2 flex flex-col gap-2">
              <button
                type="button"
                disabled={setVote.isPending || unchanged || past}
                onClick={() => save('PLANNED', time)}
                className="h-12 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground transition-opacity duration-200 disabled:opacity-50"
              >
                {setVote.isPending ? 'Saving…' : unchanged ? 'Turn the wheel to change' : `I’m coming at ${shown.clock} ${shown.meridiem}`}
              </button>
              {saved && (
                <button
                  type="button"
                  disabled={setVote.isPending}
                  onClick={() => save('CANCELLED', saved)}
                  className="h-12 rounded-full border px-4 text-sm font-semibold transition-colors duration-200 hover:bg-foreground/10"
                >
                  I’m not coming
                </button>
              )}
            </div>
          </>
        )}
        {setVote.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn’t save. Check your connection and try again.</p>}
      </div>
    </dialog>
  )
}

/** Today's plan as a tile. The whole tile is the button: tap it to pick, change or cancel the time in a sheet. */
export function ArrivalVoteCard() {
  const { data: vote, isPending, isError } = useTodayVote()
  const [open, setOpen] = useState(false)

  if (isPending) return <SkeletonCard className="tile-hero rounded-[var(--radius-lg)]" />
  if (isError) {
    return (
      <section className="tile-hero rounded-[var(--radius-lg)] border p-4">
        <p className={TILE_LABEL}>Coming today?</p>
        <p className="mt-2 text-sm">Couldn’t load today’s plan.</p>
      </section>
    )
  }

  const planned = vote?.status === 'PLANNED'
  const saved = planned ? hhmmFmt.format(new Date(vote.expected_at)) : undefined
  const shown = saved ? display(saved) : null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={shown ? `You’re coming at ${shown.clock} ${shown.meridiem}. Change` : 'Are you coming today? Pick a time'}
        className="tile-hero flex w-full flex-col rounded-[var(--radius-lg)] bg-accent p-4 text-left text-accent-foreground transition-[transform,filter] duration-200 ease-out hover:brightness-110 active:scale-[0.98] lg:p-5"
      >
        {shown ? (
          <>
            <span className={TILE_LABEL}>You’re coming</span>
            {/* Hours over minutes, the meridiem beside the hours: the time at the size of the gym count. */}
            <span className="mt-3 flex items-start gap-2">
              <span className="dot-num block text-[3.5rem] leading-[1.05] lg:text-[5rem]">
                <span className="block">{shown.hh}</span>
                <span className="block">{shown.mm}</span>
              </span>
              <span className="fig-unit mt-1 ml-0 text-[1.5rem] lg:text-[2rem]">{shown.meridiem}</span>
            </span>
          </>
        ) : (
          /* No plan yet: the question is the tile. */
          <span className="dot-num mt-1 block text-[2rem] leading-[1.1] lg:text-[2.75rem]">Are you coming today?</span>
        )}
        <span className="mt-auto pt-3 text-sm font-semibold underline decoration-2 underline-offset-4">{shown ? 'Change' : 'Pick a time'}</span>
      </button>
      <ArrivalSheet open={open} onClose={() => setOpen(false)} saved={saved} voteId={vote?.id} />
    </>
  )
}
