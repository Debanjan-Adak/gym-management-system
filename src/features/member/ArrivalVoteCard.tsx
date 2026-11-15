import { useState } from 'react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useSetVote, useTodayVote } from './api'

const timeFmt = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const hhmmFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })

function nextHour(): string {
  const next = new Date(Date.now() + 3_600_000)
  return `${hhmmFmt.format(next).slice(0, 2)}:00`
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
          <label className="text-xs" htmlFor="arrival-time">Expected arrival</label>
          <input
            id="arrival-time"
            type="time"
            required
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="h-12 rounded-md border border-black bg-transparent px-3 text-base"
          />
          <button type="submit" disabled={setVote.isPending} className="rounded-full bg-black px-4 text-sm font-semibold text-white disabled:opacity-50">
            {setVote.isPending ? 'Saving…' : "I'm coming"}
          </button>
        </form>
      )}

      {setVote.isError && <p role="alert" className="mt-2 text-xs">Couldn't save. Try again.</p>}
    </section>
  )
}
