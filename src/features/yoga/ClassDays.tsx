import { btn } from '@/components/shared/styles'
import { todayIST } from '@/features/member/dates'
import { classDay, useClassVote, useClassVotes, useYogaWeekend } from './yoga-api'

type Day = NonNullable<ReturnType<typeof useYogaWeekend>['data']>[number]
type Vote = NonNullable<ReturnType<typeof useClassVotes>['data']>[number]

function DayRow({ day, vote, dates }: { day: Day; vote?: Vote; dates: string[] }) {
  const save = useClassVote(dates)
  const label = classDay(day.class_date, todayIST())
  const pick = (status: Vote['status']) => {
    if (vote?.status !== status) save.mutate({ date: day.class_date, existingId: vote?.id, status })
  }
  return (
    <li className="flex min-w-0 flex-col gap-2">
      <p className="text-base font-bold">{label.day} <span className="kit-note font-medium">{label.date}</span></p>
      {day.agenda && <p className="whitespace-pre-line break-words text-base">{day.agenda}</p>}
      {day.closed ? <p className="kit-note text-base">Closed</p> : (
        <div role="group" aria-label={`${label.day}, ${label.date}`} className="mt-auto grid grid-cols-2 gap-2">
          {([['PLANNED', 'Coming'], ['CANCELLED', 'Not coming']] as const).map(([status, text]) => (
            <button key={status} type="button" aria-pressed={vote?.status === status} disabled={save.isPending} onClick={() => pick(status)} className={btn(vote?.status === status ? 'primary' : 'secondary', 'lg', `!px-2 disabled:!opacity-100${vote?.status === status ? '' : ' ring-1 ring-inset ring-[var(--border-strong)]'}`)}>{text}</button>
          ))}
        </div>
      )}
    </li>
  )
}

/** A yoga member's two class days: coming or not. */
export function ClassDays() {
  const weekend = useYogaWeekend()
  const days = weekend.data ?? []
  const dates = days.map((d) => d.class_date)
  const votes = useClassVotes(dates)
  const loading = weekend.isPending || (dates.length > 0 && votes.isPending)
  const failed = weekend.isError || votes.isError
  return (
    <section aria-label="Yoga classes" aria-busy={loading || undefined} className="kit-tone-ink kit-card kit-enter flex flex-col gap-4 rounded-[var(--radius-lg)] p-4">
      <h2 className="text-lg font-black leading-6">Yoga classes</h2>
      {failed ? (
        <div role="alert">
          <p className="text-base">Couldn’t load the classes.</p>
          <button type="button" onClick={() => void (weekend.isError ? weekend.refetch() : votes.refetch())} className={btn('secondary', 'md', 'mt-4')}>Try again</button>
        </div>
      ) : loading ? <div className="skeleton h-32 rounded-[var(--radius-md)]" />
        : days.length === 0 ? <p className="kit-note text-base">Classes show here with an active yoga plan.</p>
        : <ul className="flex flex-col gap-6">{days.map((d) => <DayRow key={d.class_date} day={d} vote={votes.data?.find((v) => v.arrival_date === d.class_date)} dates={dates} />)}</ul>}
    </section>
  )
}
