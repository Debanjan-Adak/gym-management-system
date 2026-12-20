import { TILE_LABEL } from '@/components/shared/StatTile'
import WheelPicker, { type WheelColumn } from '@/components/ui/wheel-picker'
import { X } from '@phosphor-icons/react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useSetVote, useTodayVote } from './api'
import { Spinner } from '@/components/ui/spinner'

const hhmmFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })

/** 18:05 becomes { hh: '06', mm: '05', clock: '6:05', meridiem: 'pm' }. */
function display(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  const mm = String(m).padStart(2, '0')
  return { hh: String(h % 12 || 12).padStart(2, '0'), mm, clock: `${h % 12 || 12}:${mm}`, meridiem: h >= 12 ? 'pm' : 'am' }
}

const pad = (n: number) => String(n).padStart(2, '0')
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))
const fromMin = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`

/** Minutes since midnight IST of the first 5-minute slot after now, or null when the day has none left. */
function firstSlot(): number | null {
  const now = toMin(hhmmFmt.format(new Date()))
  const next = Math.floor(now / 5) * 5 + 5
  return next < 24 * 60 ? next : null
}

/**
 * Two drums that only hold times still ahead today: hours from the first open slot to 11 pm, and the minutes of the
 * chosen hour (only the ones after now when it is the current hour). Past times are never on the wheel.
 */
function columnsFrom(first: number, hour: number): WheelColumn[] {
  const firstHour = Math.floor(first / 60)
  const hours = Array.from({ length: 24 - firstHour }, (_, i) => firstHour + i)
  const fromMinute = hour === firstHour ? first % 60 : 0
  const minutes = Array.from({ length: (60 - fromMinute) / 5 }, (_, i) => fromMinute + i * 5)
  return [
    { id: 'hour', label: 'Hour', className: 'w-20', options: hours.map((h) => ({ value: String(h), label: String(h % 12 || 12) })) },
    // am/pm rides beside the minutes, as on the tile.
    { id: 'minute', label: 'Minutes', className: 'w-36', options: minutes.map((m) => ({ value: pad(m), label: `${pad(m)} ${hour >= 12 ? 'pm' : 'am'}` })) },
  ]
}

/** The next whole hour, or the first open slot when that is later (or the next hour is tomorrow). */
function suggested(first: number): number {
  const nextHour = (Math.floor(first / 60) + (first % 60 ? 1 : 0)) * 60
  return nextHour < 24 * 60 ? Math.max(nextHour, first) : first
}

/**
 * The arrival time picker, over the page (not a new page): a sheet that sits on top of the bottom tab bar on phones
 * (the tabs stay visible and usable), a centered panel on PC. Non-modal on purpose, so the tab bar is not made inert.
 */
function ArrivalSheet({ open, onClose, saved, voteId }: { open: boolean; onClose: () => void; saved?: string; voteId?: string }) {
  const setVote = useSetVote()
  const closeBtn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; dy: number } | null>(null)
  const [first, setFirst] = useState<number | null>(firstSlot)
  const [time, setTime] = useState(0)

  useEffect(() => {
    if (!open) return
    const f = firstSlot()
    setFirst(f)
    // The saved time is kept when it is still ahead; a passed one starts the wheel at the first open slot.
    if (f != null) setTime(saved && toMin(saved) >= f ? toMin(saved) : suggested(f))
    setVote.reset()
    closeBtn.current?.focus()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [open])

  if (!open) return null

  const save = (status: 'PLANNED' | 'CANCELLED', t: string) =>
    setVote.mutate({ existingId: voteId, status, time: t }, { onSuccess: onClose })

  // Phones: pull the sheet down by its handle or title to close it, like a native sheet. Short pulls spring back.
  const style = (dy: number, animate: boolean) => {
    const el = panel.current
    if (!el) return
    el.style.transition = animate ? 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)' : 'none'
    el.style.transform = dy ? `translateY(${dy}px)` : ''
  }
  const dragStart = (e: PointerEvent) => {
    if (window.matchMedia('(min-width: 1024px)').matches) return
    drag.current = { y: e.clientY, dy: 0 }
    // The open animation holds its end transform, which would win over the drag offset.
    if (panel.current) panel.current.style.animation = 'none'
  }
  const dragMove = (e: PointerEvent) => {
    if (!drag.current) return
    drag.current.dy = Math.max(0, e.clientY - drag.current.y)
    if (drag.current.dy > 4) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    style(drag.current.dy, false)
  }
  const dragEnd = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.dy > 80) onClose()
    else style(0, true)
  }

  const hhmm = fromMin(time)
  const shown = display(hhmm)
  const unchanged = saved != null && hhmm === saved

  const onWheel = (v: Record<string, string>) => {
    if (first == null) return
    const h = Number(v.hour)
    // Moving to the current hour can leave a minute that has passed: snap it to the first open one.
    setTime(Math.max(h * 60 + Number(v.minute), first))
  }

  return (
    <>
      <div aria-hidden="true" onClick={onClose} className="sheet-scrim fixed inset-0 z-30 bg-black/60" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="false"
        aria-labelledby="arrival-title"
        className="sheet fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-50 max-h-[calc(85dvh-4.25rem)] overflow-hidden rounded-t-[var(--radius-lg)] border border-b-0 bg-background text-foreground lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:w-full lg:max-w-md lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[var(--radius-lg)] lg:border-b"
      >
        <div className="flex flex-col px-4 pb-4 pt-2 lg:p-6">
          <div onPointerDown={dragStart} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd} className="touch-none lg:touch-auto">
          <span aria-hidden="true" className="mx-auto mb-2 block h-1 w-10 rounded-full bg-foreground/25 lg:hidden" />
          <div className="flex items-center justify-between gap-3">
            <h2 id="arrival-title" className="font-heading text-2xl font-black">{saved ? 'Change your time' : 'When are you coming?'}</h2>
            <button ref={closeBtn} type="button" aria-label="Close" onClick={onClose} className="-mr-2 grid size-12 shrink-0 place-items-center rounded-full hover:bg-foreground/10">
              <X size={22} weight="bold" aria-hidden="true" />
            </button>
          </div>
          </div>

          {first == null ? (
            <p className="py-8 text-sm text-muted-foreground">No times left today. Plan tomorrow’s visit tomorrow.</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-muted-foreground">Others see only how many are coming each hour, never who.</p>
              <WheelPicker
                label="Arrival time"
                columns={columnsFrom(first, Math.floor(time / 60))}
                value={{ hour: String(Math.floor(time / 60)), minute: pad(time % 60) }}
                onValueChange={onWheel}
                className="mt-4 border-0 bg-transparent"
              />
              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={setVote.isPending || unchanged}
                  onClick={() => save('PLANNED', hhmm)}
                  className="h-12 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground transition-opacity duration-200 disabled:opacity-50"
                >
                  {setVote.isPending ? <><Spinner />Saving…</> : unchanged ? 'Turn the wheel to change' : `I’m coming at ${shown.clock} ${shown.meridiem}`}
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
      </div>
    </>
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
        className="tile-hero flex w-full flex-col rounded-[var(--radius-lg)] bg-[var(--occ-high-bg)] p-4 text-left text-[var(--occ-fg)] transition-[transform,filter] duration-[450ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:brightness-110 active:scale-[0.98] lg:p-4"
      >
        {/* One anatomy: label, then hours over minutes at the size of the gym count, then the footer.
            No time picked yet: three dots in the middle of the tile instead. */}
        <span className={TILE_LABEL}>{shown ? 'You’re coming' : 'Coming today?'}</span>
        {shown ? (
          <span className="mt-3 flex items-end gap-2">
            <span className="dot-num block text-[3.5rem] leading-[1.05] lg:text-[5rem]">
              <span className="block">{shown.hh}</span>
              <span className="block">{shown.mm}</span>
            </span>
            <span className="mb-1 whitespace-nowrap font-dot text-[1.6rem] leading-none opacity-75 lg:text-[2rem]">{shown.meridiem}</span>
          </span>
        ) : (
          <span aria-hidden="true" className="flex flex-1 items-center justify-center gap-2 opacity-40">
            <span className="size-2.5 rounded-full bg-current" />
            <span className="size-2.5 rounded-full bg-current" />
            <span className="size-2.5 rounded-full bg-current" />
          </span>
        )}
        {/* On the footer row of every tile: at least 8px below the content, then 48px with the first line on a 24px row. */}
        <span className="mt-auto block h-14 pt-2">
          <span className="block text-sm font-semibold leading-6 underline decoration-2 underline-offset-4">{shown ? 'Change' : 'Pick a time'}</span>
        </span>
      </button>
      <ArrivalSheet open={open} onClose={() => setOpen(false)} saved={saved} voteId={vote?.id} />
    </>
  )
}
