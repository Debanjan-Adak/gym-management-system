import { Minus, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useSetVote, useTodayVote } from './api'

const hhmmFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })

function nextHour(): string {
  const next = new Date(Date.now() + 3_600_000)
  return `${hhmmFmt.format(next).slice(0, 2)}:00`
}

/** Move an HH:MM time by some minutes, wrapping around midnight. */
function shift(hhmm: string, delta: number): string {
  const [h, m] = hhmm.split(':').map(Number)
  const total = (((h * 60 + m + delta) % 1440) + 1440) % 1440
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** 18:05 becomes { clock: '06:05', meridiem: 'PM' }. */
function display(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return { clock: `${String(h % 12 || 12).padStart(2, '0')}:${String(m).padStart(2, '0')}`, meridiem: h >= 12 ? 'PM' : 'AM' }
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
      <p className="text-base font-extrabold">{planned ? "You're coming today" : 'Coming today?'}</p>

      {planned && !editing ? (
        <>
          <p className="mt-3 font-dot text-[2.6rem] leading-none lg:text-7xl">
            {display(hhmmFmt.format(new Date(vote.expected_at))).clock}
            <span className="mt-2 block text-2xl">{display(hhmmFmt.format(new Date(vote.expected_at))).meridiem}</span>
          </p>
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
          <p className="mt-3 font-dot text-[2.6rem] leading-none lg:text-7xl" aria-live="polite">
            {display(time).clock}
            <span className="mt-2 block text-2xl">{display(time).meridiem}</span>
          </p>
          <div className="mt-auto flex flex-col gap-2 pt-4">
          <div role="group" aria-label="Expected arrival time" className="grid grid-cols-2 gap-2">
            <button type="button" aria-label="15 minutes earlier" onClick={() => setTime((t) => shift(t, -15))} className="grid h-12 place-items-center rounded-full border-2 border-black hover:bg-black/10">
              <Minus size={22} weight="bold" aria-hidden="true" />
            </button>
            <button type="button" aria-label="15 minutes later" onClick={() => setTime((t) => shift(t, 15))} className="grid h-12 place-items-center rounded-full border-2 border-black hover:bg-black/10">
              <Plus size={22} weight="bold" aria-hidden="true" />
            </button>
          </div>
          <button type="submit" disabled={setVote.isPending} className="h-12 rounded-full bg-black px-4 text-sm font-semibold text-white disabled:opacity-50">
            {setVote.isPending ? 'Saving…' : "I'm coming"}
          </button>
          </div>
        </form>
      )}

      {setVote.isError && <p role="alert" className="mt-2 text-xs">Couldn't save. Try again.</p>}
    </section>
  )
}
