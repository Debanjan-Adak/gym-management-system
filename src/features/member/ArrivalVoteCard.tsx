import { useState } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useSetVote, useTodayVote } from './api'

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' })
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
    <section className="tile-hero flex flex-col justify-between rounded-[var(--radius-lg)] bg-accent p-4 text-accent-foreground lg:p-5">
      <p className="text-sm font-medium">{planned ? "You're coming today" : 'Coming today?'}</p>

      {planned && !editing ? (
        <>
          <p className="mt-2 font-dot text-3xl leading-none">{timeFmt.format(new Date(vote.expected_at))}</p>
          <div className="mt-4 flex flex-col gap-2">
            <button onClick={() => setEditing(true)} className="rounded-full bg-black px-4 text-sm font-semibold text-white">Change</button>
            <button
              disabled={setVote.isPending}
              onClick={() => setVote.mutate({ existingId: vote.id, status: 'CANCELLED', time: hhmmFmt.format(new Date(vote.expected_at)) })}
              className="rounded-full border border-black px-4 text-sm font-semibold"
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <form
          className="mt-3 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            setVote.mutate({ existingId: vote?.id, status: 'PLANNED', time }, { onSuccess: () => setEditing(false) })
          }}
        >
          <div role="group" aria-label="Expected arrival time" className="flex items-center justify-between gap-2">
            <button type="button" aria-label="15 minutes earlier" onClick={() => setTime((t) => shift(t, -15))} className="grid size-10 shrink-0 place-items-center rounded-full border border-black font-dot text-2xl leading-none">
              -
            </button>
            <p className="min-w-0 text-center" aria-live="polite">
              <span className="font-dot text-4xl leading-none">{display(time).clock}</span>
              <span className="ml-1 font-dot text-lg">{display(time).meridiem}</span>
            </p>
            <button type="button" aria-label="15 minutes later" onClick={() => setTime((t) => shift(t, 15))} className="grid size-10 shrink-0 place-items-center rounded-full border border-black font-dot text-2xl leading-none">
              +
            </button>
          </div>
          <button type="submit" disabled={setVote.isPending} className="rounded-full bg-black px-4 text-sm font-semibold text-white disabled:opacity-50">
            {setVote.isPending ? 'Saving…' : "I'm coming"}
          </button>
        </form>
      )}

      {setVote.isError && <p role="alert" className="mt-2 text-xs">Couldn't save. Try again.</p>}
    </section>
  )
}
