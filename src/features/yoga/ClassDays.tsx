import { Check } from '@phosphor-icons/react'
import { useRef } from 'react'
import { btn } from '@/components/shared/styles'
import { useMyVisitTimes } from '@/features/member/api'
import { visitDate } from '@/features/member/attendance-stats'
import { todayIST } from '@/features/member/dates'
import { classDay, useClassVote, useClassVotes, useYogaWeekend } from './yoga-api'

type Day = NonNullable<ReturnType<typeof useYogaWeekend>['data']>[number]
type Vote = NonNullable<ReturnType<typeof useClassVotes>['data']>[number]

const card = 'kit-card rounded-[var(--radius-lg)] p-4'

/** One class day: the day and where you stand on the left, the one thing to do about it on the right. */
function DayCard({ day, vote, dates, there }: { day: Day; vote?: Vote; dates: string[]; there: boolean }) {
  const save = useClassVote(dates)
  const main = useRef<HTMLButtonElement>(null)
  const label = classDay(day.class_date, todayIST())
  const state = day.closed ? 'closed' : there ? 'there' : vote?.status ?? 'ask'
  const lit = state === 'there' || state === 'PLANNED'
  // Not `disabled` while saving: a disabled button drops the keyboard's focus.
  const pick = (status: Vote['status']) => {
    if (!save.isPending) save.mutate({ date: day.class_date, existingId: vote?.id, status })
  }
  const press = 'motion-reduce:!transition-none'
  return (
    <li className={`${card} ${lit ? 'kit-tone-orange' : 'kit-tone-ink'} flex min-w-0 flex-col gap-3 transition-colors duration-[var(--dur-press)] motion-reduce:transition-none`}>
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2">
        <div className="whitespace-nowrap">
          <p className="text-base font-bold leading-6">{label.day} <span className="kit-note font-medium">{label.date}</span></p>
          <p role="status" className={`flex items-center gap-1 text-base leading-6 ${lit ? 'font-bold' : state === 'ask' ? '' : 'kit-note'}`}>
            {lit && <Check size={20} weight="bold" className="shrink-0" aria-hidden="true" />}
            {{ closed: 'Closed', there: 'You were there', PLANNED: 'You’re coming', CANCELLED: 'Not coming', ask: 'Coming?' }[state]}
          </p>
        </div>
        {state !== 'closed' && state !== 'there' && (
          <div role="group" aria-label={`${label.day}, ${label.date}`} className="flex shrink-0 gap-2">
            {state === 'ask' && (
              <button type="button" onClick={() => { main.current?.focus(); pick('CANCELLED') }} className={btn('secondary', 'lg', `!px-4 ring-1 ring-inset ring-[var(--border-strong)] ${press}`)}>No</button>
            )}
            {/* One button through every answer, so the keyboard stays on it when the words change. */}
            <button ref={main} type="button" aria-disabled={save.isPending || undefined} onClick={() => pick(state === 'PLANNED' ? 'CANCELLED' : 'PLANNED')}
              className={btn(state === 'PLANNED' ? 'quiet' : 'primary', 'lg', `${state === 'PLANNED' ? '!bg-[var(--occ-fg)] !text-white' : ''} ${state === 'ask' ? '!px-4' : '!px-3'} ${press}`)}>
              {state === 'ask' ? 'Yes' : state === 'PLANNED' ? 'Can’t come' : 'I’m coming'}
            </button>
          </div>
        )}
      </div>
      {day.agenda && <p className="whitespace-pre-line break-words text-base">{day.agenda}</p>}
    </li>
  )
}

/** A yoga member's two class days: coming or not. */
export function ClassDays() {
  const weekend = useYogaWeekend()
  const days = weekend.data ?? []
  const dates = days.map((d) => d.class_date)
  const votes = useClassVotes(dates)
  const visits = useMyVisitTimes()
  const came = new Set((visits.data ?? []).map((v) => visitDate(v.check_in)))
  const loading = weekend.isPending || (dates.length > 0 && (votes.isPending || visits.isPending))
  const failed = weekend.isError || votes.isError
  const pair = 'grid gap-[var(--tile-gap)] lg:grid-cols-2'
  return (
    <section aria-label="Yoga classes" aria-busy={loading || undefined} className="kit-enter flex min-w-0 flex-col gap-2">
      <div className="flex min-h-12 items-center">
        <h2 className="text-lg font-extrabold leading-6">Yoga classes</h2>
      </div>
      {failed ? (
        <div role="alert" className={`kit-tone-ink ${card}`}>
          <p className="text-base">Couldn’t load the classes.</p>
          <button type="button" onClick={() => void (weekend.isError ? weekend.refetch() : votes.refetch())} className={btn('secondary', 'md', 'mt-4')}>Try again</button>
        </div>
      ) : loading ? (
        <div aria-hidden="true" className={pair}>
          <div className="skeleton h-20 rounded-[var(--radius-lg)]" />
          <div className="skeleton h-20 rounded-[var(--radius-lg)]" />
        </div>
      ) : days.length === 0 ? <p className={`kit-tone-ink kit-note text-base ${card}`}>Classes show here with an active yoga plan.</p>
        : <ul className={pair}>{days.map((d) => <DayCard key={d.class_date} day={d} vote={votes.data?.find((v) => v.arrival_date === d.class_date)} dates={dates} there={came.has(d.class_date)} />)}</ul>}
    </section>
  )
}
