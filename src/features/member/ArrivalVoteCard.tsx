import { TILE_LABEL } from '@/components/shared/StatTile'
import WheelPicker, { type WheelColumn } from '@/components/ui/wheel-picker'
import { Sheet } from '@/components/shared/Sheet'
import { useEffect, useState } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useSetVote, useTodayVote } from './api'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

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
  const [first, setFirst] = useState<number | null>(firstSlot)
  const [time, setTime] = useState(0)

  useEffect(() => {
    if (!open) return
    const f = firstSlot()
    setFirst(f)
    // The saved time is kept when it is still ahead; a passed one starts the wheel at the first open slot.
    if (f != null) setTime(saved && toMin(saved) >= f ? toMin(saved) : suggested(f))
    setVote.reset()
  }, [open])

  if (!open) return null

  const save = (status: 'PLANNED' | 'CANCELLED', t: string) =>
    setVote.mutate({ existingId: voteId, status, time: t }, { onSuccess: onClose })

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
    <Sheet open={open} onClose={onClose} title={saved ? 'Change your time' : 'When are you coming?'}>
      {first == null ? (
        <p className="py-8 text-base text-muted-foreground">No times left today. Plan tomorrow’s visit tomorrow.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-base text-muted-foreground">Others see only how many are coming each hour, never who.</p>
          <WheelPicker
            label="Arrival time"
            columns={columnsFrom(first, Math.floor(time / 60))}
            value={{ hour: String(Math.floor(time / 60)), minute: pad(time % 60) }}
            onValueChange={onWheel}
            className="border-0 bg-transparent"
          />
          <div className="flex flex-col gap-2">
            <button type="button" disabled={setVote.isPending || unchanged} onClick={() => save('PLANNED', hhmm)} className={btn('primary', 'lg')}>
              {setVote.isPending ? <><Spinner />Saving…</> : unchanged ? 'Turn the wheel to change' : `I’m coming at ${shown.clock} ${shown.meridiem}`}
            </button>
            {saved && (
              <button type="button" disabled={setVote.isPending} onClick={() => save('CANCELLED', saved)} className={btn('secondary', 'lg')}>
                I’m not coming
              </button>
            )}
          </div>
        </div>
      )}
      {setVote.isError && <p role="alert" className="mt-2 text-base text-[var(--danger)]">Couldn’t save. Check your connection and try again.</p>}
    </Sheet>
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
        className="tile-hero flex w-full flex-col rounded-[var(--radius-lg)] bg-[var(--ref-blue)] p-4 text-left text-[var(--occ-fg)] transition-[transform,filter] duration-[var(--dur-page)] ease-[var(--ease-out)] hover:brightness-110 active:scale-[0.98] lg:p-4"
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
            <span className="mb-1 whitespace-nowrap text-[1.6rem] font-bold leading-none opacity-75 lg:text-[2rem]">{shown.meridiem}</span>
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
