import { Check, FlowerLotus } from '@phosphor-icons/react'
import { useRef, useState, type ReactNode } from 'react'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { useMyVisitTimes } from '@/features/member/api'
import { visitDate } from '@/features/member/attendance-stats'
import { todayIST } from '@/features/member/dates'
import { classCards } from './class-days'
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
  const pick = (status: 'PLANNED' | 'CANCELLED') => {
    if (!save.isPending) save.mutate({ date: day.class_date, existingId: vote?.id, status })
  }
  const label = classDay(day.class_date, todayIST())
  const weekday = new Date(`${day.class_date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' })
  return {
    state,
    when: label.day === 'Today' || label.day === 'Tomorrow' ? label.day.toLowerCase() : `on ${weekday}`,
    lit: state === 'there' || state === 'PLANNED',
    label,
    weekday,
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
  const { state, lit, label, weekday, when, open, stays, no } = useAnswer(props)
  const orange = state === 'ask' || lit
  const big = `!h-14 flex-1 !px-3 ${press}`
  return (
    <section aria-label="Yoga class" className={`${card} ${orange ? 'kit-tone-orange' : 'kit-tone-ink'} kit-block-hero flex min-w-0 flex-col gap-3 ${fade}`}>
      <p className="flex min-h-7 items-center gap-2 text-base font-medium leading-5">
        <FlowerLotus size={20} weight="fill" className="-ml-1 shrink-0" aria-hidden="true" />Yoga class
      </p>
      <div>
        {/* Two lines are kept, so the card does not jump between answers. */}
        <div className="flex min-h-18 items-center justify-between gap-2">
          <p role="status" className="min-w-0 text-[2rem] font-black leading-9">
            {{ closed: `Closed ${when}`, there: `You were there ${when}`, PLANNED: `You’re coming ${when}`, CANCELLED: `Not coming ${when}`, ask: `Are you coming ${when}?` }[state]}
          </p>
          {lit && <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-[var(--occ-fg)] text-white"><Check size={28} weight="bold" /></span>}
        </div>
        <p className="mt-1 text-xl font-bold leading-7">{weekday} {label.date}</p>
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
    </section>
  )
}

/** The other class day, today included, in half a row: the question or the answer, and the buttons at the bottom. A tap on the agenda shows all of it. */
function DayTile(props: CardProps) {
  const { day } = props
  const { state, lit, label, weekday, when, open, stays, no } = useAnswer(props)
  const [reading, setReading] = useState(false)
  // On Fridays and Saturdays the other day is still "on Sunday", not "tomorrow".
  const on = label.day === 'Today' ? when : `on ${weekday}`
  const big = `min-w-0 flex-1 !px-1 ${press}`
  return (
    <section aria-label={`${weekday} class`} className={`kit-card rounded-[var(--radius-lg)] p-3 min-[360px]:p-4 ${lit ? 'kit-tone-orange' : 'kit-tone-ink'} flex min-w-0 flex-col gap-2 ${fade}`}>
      <div>
        <p role="status" className="text-lg font-black leading-6">
          {{ closed: `Closed ${on}`, there: `You were there ${on}`, PLANNED: `You’re coming ${on}`, CANCELLED: `Not coming ${on}`, ask: `Are you coming ${on}?` }[state]}
        </p>
        <p className="mt-1 flex items-center gap-1 text-base font-bold leading-6">{lit && <Check size={20} weight="bold" aria-hidden="true" />}{label.date}</p>
      </div>
      {day.agenda && (
        <button type="button" aria-haspopup="dialog" onClick={() => setReading(true)} className="min-h-11 text-left text-base leading-6 underline underline-offset-4">
          <span className="line-clamp-2 break-words">{day.agenda}</span>
        </button>
      )}
      {open && (
        <div role="group" aria-label={`${weekday}, ${label.date}`} className="mt-auto flex gap-2">
          {state === 'ask' && (
            <button type="button" onClick={no} className={btn('secondary', 'lg', `ring-1 ring-inset ring-[var(--border-strong)] ${big}`)}>No</button>
          )}
          <button {...stays} className={btn(state === 'PLANNED' ? 'quiet' : 'primary', 'lg', `${state === 'PLANNED' ? outline : ''} ${big}`)}>
            {state === 'ask' ? 'Yes' : state === 'PLANNED' ? 'Can’t come' : 'I’m coming'}
          </button>
        </div>
      )}
      <Sheet open={reading} onClose={() => setReading(false)} title={`${weekday} ${label.date}`}>
        <p className="whitespace-pre-line break-words text-base">{day.agenda}</p>
      </Sheet>
    </section>
  )
}

/** A yoga member's class days: the next one after today as the big card, then the other day beside what `beside` draws
 *  (told whether it has half the row or all of it). */
export function ClassDays({ beside }: { beside: (narrow: boolean) => ReactNode }) {
  const weekend = useYogaWeekend()
  const days = weekend.data ?? []
  const dates = days.map((d) => d.class_date)
  const votes = useClassVotes(dates)
  const visits = useMyVisitTimes()
  const came = new Set((visits.data ?? []).map((v) => visitDate(v.check_in)))
  const loading = weekend.isPending || (dates.length > 0 && (votes.isPending || visits.isPending))
  const failed = weekend.isLoadingError || votes.isLoadingError
  // By date and closed days only: answering never swaps the cards.
  const picked = classCards(days, todayIST())
  const next = picked.main
  const other = failed || loading ? undefined : picked.other
  const narrow = loading || !!other
  const props = (d: Day) => ({ day: d, vote: votes.data?.find((v) => v.arrival_date === d.class_date), dates, there: came.has(d.class_date) })
  return (
    <div aria-busy={loading || undefined} className="flex min-w-0 flex-col gap-[var(--tile-gap)] [&>:last-child]:grow">
      {failed ? (
        <div role="alert" className={`kit-tone-ink ${card}`}>
          <p className="text-base">Couldn’t load the classes.</p>
          <button type="button" onClick={() => void (weekend.isLoadingError ? weekend.refetch() : votes.refetch())} className={btn('secondary', 'md', 'mt-4')}>Try again</button>
        </div>
      ) : loading ? <div aria-hidden="true" className="skeleton kit-block-hero rounded-[var(--radius-lg)]" />
        : !next ? <p className={`kit-tone-ink kit-note text-base ${card}`}>Classes show here with an active yoga plan.</p>
        : <NextCard key={next.class_date} {...props(next)} />}
      <div className={`grid gap-[var(--tile-gap)] ${narrow ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {loading && <div aria-hidden="true" className="skeleton rounded-[var(--radius-lg)]" />}
        {other && <DayTile key={other.class_date} {...props(other)} />}
        <div className="grid min-w-0 grid-cols-1">{beside(narrow)}</div>
      </div>
    </div>
  )
}
