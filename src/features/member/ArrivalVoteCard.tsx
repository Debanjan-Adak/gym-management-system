import { Figure, ROW_EM } from '@/components/shared/Figure'
import { TILE_LABEL, TileFoot } from '@/components/shared/StatTile'
import { X } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useSetVote, useTodayVote } from './api'

const hhmmFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })

/** Every half hour of the day, as HH:MM. */
const SLOTS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

/** The half hours still ahead today (IST), plus `keep` (the saved time) so it stays visible even once it has passed. */
function slotsLeft(keep?: string) {
  const now = hhmmFmt.format(new Date())
  const left = SLOTS.filter((t) => t > now)
  return keep && !left.includes(keep) ? [keep, ...left] : left
}

/** 18:05 becomes { clock: '6:05', meridiem: 'pm' }. */
function display(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return { clock: `${h % 12 || 12}:${String(m).padStart(2, '0')}`, meridiem: h >= 12 ? 'pm' : 'am' }
}

/**
 * The arrival time picker, over the page (not a new page): a sheet from the bottom on phones, a centered panel on PC.
 * Native <dialog> gives the top layer, focus trap and Escape for free.
 */
function ArrivalSheet({ open, onClose, saved, voteId }: { open: boolean; onClose: () => void; saved?: string; voteId?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const setVote = useSetVote()
  const slots = slotsLeft(saved)
  const [time, setTime] = useState(saved ?? slots[0])

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      setTime(saved ?? slotsLeft(saved)[0])
      setVote.reset()
      d.showModal()
    }
    if (!open && d.open) d.close()
  }, [open])

  const save = (status: 'PLANNED' | 'CANCELLED', t: string) =>
    setVote.mutate({ existingId: voteId, status, time: t }, { onSuccess: onClose })

  const shown = time ? display(time) : null
  const unchanged = saved != null && time === saved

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

        {slots.length === 0 ? (
          <p className="py-8 text-sm text-muted-foreground">No times left today. Plan tomorrow’s visit tomorrow.</p>
        ) : (
          <>
            <p className="mt-3 text-sm text-muted-foreground">Others see only how many are coming each hour, never who.</p>
            <div role="radiogroup" aria-label="Arrival time" className="-mx-1 mt-4 grid min-h-0 grid-cols-3 gap-2 overflow-y-auto px-1 pb-1">
              {slots.map((t) => {
                const on = t === time
                const d = display(t)
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    ref={(el) => { if (on && el && open) el.scrollIntoView({ block: 'nearest' }) }}
                    onClick={() => setTime(t)}
                    className={`h-12 rounded-full border font-dot text-lg transition-colors duration-200 ${on ? 'border-accent bg-accent text-accent-foreground' : 'hover:bg-foreground/10'}`}
                  >
                    {d.clock}<span className="ml-1 text-xs">{d.meridiem}</span>
                  </button>
                )
              })}
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                disabled={setVote.isPending || !time || unchanged}
                onClick={() => save('PLANNED', time)}
                className="h-12 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground transition-opacity duration-200 disabled:opacity-50"
              >
                {setVote.isPending ? 'Saving…' : unchanged ? 'Pick a new time' : shown ? `I’m coming at ${shown.clock} ${shown.meridiem}` : 'I’m coming'}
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
        aria-label={shown ? `You're coming at ${shown.clock} ${shown.meridiem}. Change` : 'Coming today? Pick a time'}
        className="tile-hero flex w-full flex-col rounded-[var(--radius-lg)] bg-accent p-4 text-left text-accent-foreground transition-[transform,filter] duration-200 ease-out hover:brightness-110 active:scale-[0.98] lg:p-5"
      >
        <span className={TILE_LABEL}>{shown ? 'You’re coming' : 'Coming today?'}</span>
        {shown ? (
          <Figure fitEm={ROW_EM} top value={shown.clock} unit={shown.meridiem} />
        ) : (
          <Figure fitEm={ROW_EM} top value="–" />
        )}
        <TileFoot>
          <p className="text-sm font-semibold underline decoration-2 underline-offset-4">{shown ? 'Change' : 'Pick a time'}</p>
        </TileFoot>
      </button>
      <ArrivalSheet open={open} onClose={() => setOpen(false)} saved={saved} voteId={vote?.id} />
    </>
  )
}
