import { Check, FlowerLotus } from '@phosphor-icons/react'
import { useRef } from 'react'
import { btn } from '@/components/shared/styles'
import { useMyVisitTimes } from '@/features/member/api'
import { visitDate } from '@/features/member/attendance-stats'
import { todayIST } from '@/features/member/dates'
import { classDay, useClassVote, useClassVotes, useYogaWeekend } from './yoga-api'

type Day = NonNullable<ReturnType<typeof useYogaWeekend>['data']>[number]
type Vote = NonNullable<ReturnType<typeof useClassVotes>['data']>[number]

const card = 'kit-card rounded-[var(--radius-lg)] p-4'

const press = 'motion-reduce:!transition-none'
const fade = 'transition-colors duration-[var(--dur-press)] motion-reduce:transition-none'
/** The filled button on a lavender card: black, as on every coloured tile. */
const ink = '!bg-[var(--occ-fg)] !text-white'
const outline = 'border-2 border-[var(--occ-fg)] !text-[var(--occ-fg)]'

type CardProps = { day: Day; vote?: Vote; dates: string[]; there: boolean }

/** Where a member stands on one class day, and how to change it. Both cards use it. */
function useAnswer({ day, vote, dates, there }: CardProps) {
  const save = useClassVote(dates)
  const main = useRef<HTMLButtonElement>(null)
  const state = day.closed ? 'closed' : there ? 'there' : vote?.status ?? 'ask'
  // Not `disabled` while saving: a disabled button drops the keyboard's focus.
  const pick = (status: Vote['status']) => {
    if (!save.isPending) save.mutate({ date: day.class_date, existingId: vote?.id, status })
  }
  return {
    state,
    lit: state === 'there' || state === 'PLANNED',
    label: classDay(day.class_date, todayIST()),
    open: state !== 'closed' && state !== 'there',
    /** For the button that stays through every answer, so the keyboard stays on it when the words change. */
    stays: {
      ref: main,
      type: 'button' as const,
      'aria-disabled': save.isPending || undefined,
      onClick: () => pick(state === 'PLANNED' ? 'CANCELLED' : 'PLANNED'),
    },
    /** "No" goes away once answered, so it hands the keyboard on first. */
    no: () => { main.current?.focus(); pick('CANCELLED') },
  }
}

/** The next class: the main card on Home, as big as a top slide. */
function NextCard(props: CardProps) {
  const { day } = props
  const { state, lit, label, open, stays, no } = useAnswer(props)
  const when = label.day === 'Today' || label.day === 'Tomorrow' ? label.day.toLowerCase() : label.day
  const weekday = new Date(`${day.class_date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' })
  const orange = state === 'ask' || lit
  const big = `!h-14 flex-1 !px-3 ${press}`
  return (
    <li className={`${card} ${orange ? 'kit-tone-orange' : 'kit-tone-ink'} kit-block-hero flex min-w-0 flex-col gap-3 ${fade}`}>
      <p className="flex min-h-7 items-center gap-2 text-base font-medium leading-5">
        <FlowerLotus size={20} weight="fill" className="-ml-1 shrink-0" aria-hidden="true" />Yoga class
      </p>
      <div>
        {/* Two lines are kept, so the card does not jump between answers. */}
        <div className="flex min-h-18 items-center justify-between gap-2">
          <p role="status" className="min-w-0 text-[2rem] font-black leading-9">
            {{ closed: `Closed ${when}`, there: `You were there ${when}`, PLANNED: `You’re coming ${when}`, CANCELLED: `Not coming ${when}`, ask: `Coming ${when}?` }[state]}
          </p>
          {lit && <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-[var(--occ-fg)] text-white"><Check size={28} weight="bold" /></span>}
        </div>
        <p className="kit-note text-base font-medium leading-6">{weekday} {label.date}</p>
      </div>
      {day.agenda && <p className="whitespace-pre-line break-words text-base">{day.agenda}</p>}
      {open && (
        <div role="group" aria-label={`${label.day}, ${label.date}`} className="mt-auto flex gap-2">
          {state === 'ask' && <button type="button" onClick={no} className={btn('quiet', 'lg', `${outline} ${big}`)}>No</button>}
          <button {...stays} className={btn(state === 'CANCELLED' ? 'primary' : 'quiet', 'lg', `${state === 'ask' ? ink : state === 'PLANNED' ? outline : ''} ${big}`)}>
            {state === 'ask' ? 'Yes' : state === 'PLANNED' ? 'Can’t come' : 'I’m coming'}
          </button>
        </div>
      )}
    </li>
  )
}

/** The other class day: the day and where you stand on the left, the one thing to do about it on the right. */
function DayCard(props: CardProps) {
  const { day } = props
  const { state, lit, label, open, stays, no } = useAnswer(props)
  return (
    <li className={`${card} ${lit ? 'kit-tone-orange' : 'kit-tone-ink'} flex min-w-0 flex-col gap-3 ${fade}`}>
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-2">
        <div className="whitespace-nowrap">
          <p className="text-base font-bold leading-6">{label.day} <span className="kit-note font-medium">{label.date}</span></p>
          <p role="status" className={`flex items-center gap-1 text-base leading-6 ${lit ? 'font-bold' : state === 'ask' ? '' : 'kit-note'}`}>
            {lit && <Check size={20} weight="bold" className="shrink-0" aria-hidden="true" />}
            {{ closed: 'Closed', there: 'You were there', PLANNED: 'You’re coming', CANCELLED: 'Not coming', ask: 'Coming?' }[state]}
          </p>
        </div>
        {open && (
          <div role="group" aria-label={`${label.day}, ${label.date}`} className="flex shrink-0 gap-2">
            {state === 'ask' && (
              <button type="button" onClick={no} className={btn('secondary', 'lg', `!px-4 ring-1 ring-inset ring-[var(--border-strong)] ${press}`)}>No</button>
            )}
            <button {...stays} className={btn(state === 'PLANNED' ? 'quiet' : 'primary', 'lg', `${state === 'PLANNED' ? outline : ''} ${state === 'ask' ? '!px-4' : '!px-3'} ${press}`)}>
              {state === 'ask' ? 'Yes' : state === 'PLANNED' ? 'Can’t come' : 'I’m coming'}
            </button>
          </div>
        )}
      </div>
      {day.agenda && <p className="whitespace-pre-line break-words text-base">{day.agenda}</p>}
    </li>
  )
}

/** A yoga member's two class days: coming or not. The next one is the big card. */
export function ClassDays() {
  const weekend = useYogaWeekend()
  const days = weekend.data ?? []
  const dates = days.map((d) => d.class_date)
  const votes = useClassVotes(dates)
  const visits = useMyVisitTimes()
  const came = new Set((visits.data ?? []).map((v) => visitDate(v.check_in)))
  const loading = weekend.isPending || (dates.length > 0 && (votes.isPending || visits.isPending))
  const failed = weekend.isError || votes.isError
  // By date, closed and checked in only: answering never swaps the cards.
  const next = days.find((d) => !d.closed && !came.has(d.class_date)) ?? days[0]
  const stack = 'flex flex-col gap-[var(--tile-gap)]'
  const props = (d: Day) => ({ day: d, vote: votes.data?.find((v) => v.arrival_date === d.class_date), dates, there: came.has(d.class_date) })
  return (
    <section aria-label="Yoga classes" aria-busy={loading || undefined} className="kit-enter flex min-w-0 flex-col">
      {failed ? (
        <div role="alert" className={`kit-tone-ink ${card}`}>
          <p className="text-base">Couldn’t load the classes.</p>
          <button type="button" onClick={() => void (weekend.isError ? weekend.refetch() : votes.refetch())} className={btn('secondary', 'md', 'mt-4')}>Try again</button>
        </div>
      ) : loading ? (
        <div aria-hidden="true" className={stack}>
          <div className="skeleton kit-block-hero rounded-[var(--radius-lg)]" />
          <div className="skeleton h-20 rounded-[var(--radius-lg)]" />
        </div>
      ) : days.length === 0 ? <p className={`kit-tone-ink kit-note text-base ${card}`}>Classes show here with an active yoga plan.</p>
        : (
          <ul className={stack}>
            <NextCard key={next.class_date} {...props(next)} />
            {days.filter((d) => d !== next).map((d) => <DayCard key={d.class_date} {...props(d)} />)}
          </ul>
        )}
    </section>
  )
}
