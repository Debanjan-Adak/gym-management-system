import { ArrowClockwise, Clock } from '@phosphor-icons/react'
import { Block } from '@/components/kit'
import WheelPicker, { type WheelColumn } from '@/components/ui/wheel-picker'
import { Sheet } from '@/components/shared/Sheet'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useOffer } from '@/features/push/offer'
import { useSetVote, useTodayVote } from './api'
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
  }, [open])

  if (!open) return null

  // Shows on the card at once; a failed save puts the old time back and offers it again.
  const save = (status: 'PLANNED' | 'CANCELLED', t: string) => {
    setVote.mutate({ existingId: voteId || undefined, status, time: t })
    if (status === 'PLANNED') useOffer.getState().ask()
    onClose()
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
    <Sheet open={open} onClose={onClose} title={saved ? 'Change your time' : 'When are you coming?'}>
      {first == null ? (
        <p className="py-8 text-base text-muted-foreground">No times left today.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <WheelPicker
            label="Arrival time"
            columns={columnsFrom(first, Math.floor(time / 60))}
            value={{ hour: String(Math.floor(time / 60)), minute: pad(time % 60) }}
            onValueChange={onWheel}
            className="border-0 bg-transparent"
          />
          <div className="flex flex-col gap-2">
            <button type="button" disabled={unchanged} onClick={() => save('PLANNED', hhmm)} className={btn('primary', 'lg')}>
              {unchanged ? 'Pick a new time' : `I’m coming at ${shown.clock} ${shown.meridiem}`}
            </button>
            {saved && (
              <button type="button" onClick={() => save('CANCELLED', saved)} className={btn('secondary', 'lg')}>
                I’m not coming
              </button>
            )}
          </div>
        </div>
      )}
    </Sheet>
  )
}

/** Today's plan. The whole card is the button: tap it to pick, change or cancel the time in a sheet. */
export function ArrivalVoteCard() {
  const { data: vote, isPending, isLoadingError: isError, refetch } = useTodayVote()
  const [open, setOpen] = useState(false)
  // A tapped "Are you coming today?" alert opens the picker.
  const [params, setParams] = useSearchParams()
  const asked = params.has('vote')
  useEffect(() => {
    if (!asked || isPending) return
    setOpen(true)
    params.delete('vote')
    setParams(params, { replace: true })
  }, [asked, isPending])

  // Not green, yellow, orange or red: those say how busy the gym is on the tile beside it.
  const tone = 'lilac'
  if (isPending) return <Block tone={tone} icon={Clock} label="Coming today?" loading />
  if (isError) return <Block tone={tone} icon={Clock} label="Coming today?" figure="–" note="Couldn’t load" action={{ label: 'Try again', Icon: ArrowClockwise, onClick: () => void refetch() }} />

  const planned = vote?.status === 'PLANNED'
  // No time: said "coming" to a yoga class, so the card offers to pick one.
  const saved = planned && vote.expected_at ? hhmmFmt.format(new Date(vote.expected_at)) : undefined
  const shown = saved ? display(saved) : null

  return (
    <div className={`min-w-0 [&>*]:h-full ${shown ? 'max-[359px]:[&_.dot-num]:flex-nowrap max-[359px]:[&_.kit-unit]:ml-1' : '[&_.kit-icon]:size-10'}`}>
      <Block
        tone={tone} onOpen={() => setOpen(true)}
        label={shown ? 'Coming at' : 'Coming today?'}
        icon={Clock}
        figure={shown?.clock}
        unit={shown?.meridiem}
        // No time yet: a plain tile with the big clock, 40px like those on More (set on the wrapper).
        note={shown ? 'Change' : undefined}
        spoken={shown ? undefined : 'Pick a time'}
      />
      <ArrivalSheet open={open} onClose={() => setOpen(false)} saved={saved} voteId={vote?.id} />
    </div>
  )
}
