import { Barbell, BowlFood, CaretDown, CaretLeft, CaretRight, type Icon } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Avatar, ListCard, ListRow, RowTag } from '@/components/shared/ListCard'
import { QueryList } from '@/components/shared/QueryState'
import { StatTile, TONE } from '@/components/shared/StatTile'
import { UnderConstruction } from '@/components/shared/UnderConstruction'
import { supabase } from '@/lib/supabase/client'
import { useMyAttendanceRange, useUserId } from './api'
import { addDays, DAY_LETTERS, istParts, mondayOf, todayIst } from '../owner/ist'
import { shortDate } from './dates'
import { buttonRow } from '@/components/shared/Field'
import { Spinner } from '@/components/ui/spinner'
import { btn } from '@/components/shared/styles'

// Workouts your trainer has sent. You confirm that you did the session, or dispute it with a comment.

function useMyWorkouts() {
  const userId = useUserId()
  return useQuery({
    queryKey: ['member', userId, 'workouts'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('workout_sessions')
        .select('id, title, session_date, trainer_notes, workout_exercises(id, exercise_order, exercise_name, sets, reps, weight_kg), workout_confirmations(response, member_comment, responded_at)')
        .eq('status', 'SUBMITTED')
        .order('session_date', { ascending: false })
        .limit(50)
      if (error) throw error
      return data
    },
  })
}

function useRespond() {
  const userId = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, response, comment }: { id: string; response: 'CONFIRMED' | 'DISPUTED'; comment: string }) => {
      // "I did this" goes through complete_workout (checks the workout is yours, stamps the time); a dispute carries a comment.
      const { error } = response === 'CONFIRMED'
        ? await supabase.rpc('complete_workout', { p_session: id })
        : await supabase.from('workout_confirmations').insert({ workout_session_id: id, member_user_id: userId, response, member_comment: comment || null })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['member', userId, 'workouts'] }),
  })
}

function Respond({ id, onFill = false }: { id: string; onFill?: boolean }) {
  // On a coloured tile the quiet button is white with dark text, so it reads on any fill.
  const quiet = btn('secondary', 'sm', onFill ? '!border-transparent !bg-white !text-black hover:!bg-white/90' : '')
  const respond = useRespond()
  const [disputing, setDisputing] = useState(false)
  const [comment, setComment] = useState('')
  return (
    <div className="flex flex-col gap-2">
      {!disputing ? (
        <div className={buttonRow}>
          <button type="button" disabled={respond.isPending} onClick={() => respond.mutate({ id, response: 'CONFIRMED', comment: '' })} className={btn('primary', 'sm')}>
            {respond.isPending ? <><Spinner />Saving…</> : 'I did this'}
          </button>
          <button type="button" onClick={() => setDisputing(true)} className={quiet}>Not right</button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (comment.trim().length >= 3) respond.mutate({ id, response: 'DISPUTED', comment: comment.trim() })
          }}
        >
          <input aria-label="What was different" placeholder="What was different?" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={300} className="h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-4 text-base" />
          <div className={buttonRow}>
            <button type="submit" disabled={comment.trim().length < 3 || respond.isPending} className={btn('primary', 'sm')}>Send reply</button>
            <button type="button" onClick={() => setDisputing(false)} className={quiet}>Back</button>
          </div>
        </form>
      )}
      {respond.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t save. Try again.</p>}
    </div>
  )
}

// AI features are not built yet (owner decision). They sit at the very end of the page, after everything people can use,
// one card each so it is clear what is coming. The meal log is built (Nutrition), so it is not listed here. No sample content.
function ComingLater() {
  const items: { Icon: Icon; title: string }[] = [
    { Icon: Barbell, title: 'Monthly AI workout plan' },
    { Icon: BowlFood, title: 'Monthly AI diet chart' },
  ]
  return (
    <section aria-label="Coming later" className="mt-8 rounded-[var(--radius-lg)] bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">Coming later</h2>
        <UnderConstruction />
      </div>
      <ul className="flex flex-col gap-2">
        {items.map(({ Icon, title }) => (
          <li key={title} className="flex min-h-12 items-center gap-3 rounded-2xl bg-[var(--surface-2)] px-3">
            <Icon size={22} className="shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 text-base font-semibold">{title}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

type Workout = NonNullable<ReturnType<typeof useMyWorkouts>['data']>[number]

/** One workout: name, date and exercise count on a line; tap to see the exercises, notes and the confirm buttons. */
function WorkoutRow({ w }: { w: Workout }) {
  const [open, setOpen] = useState(false)
  const respond = useRespond()
  const response = w.workout_confirmations[0]?.response
  const n = w.workout_exercises.length
  return (
    <ListRow className="!py-3" swipe={response ? undefined : { label: 'Done', side: 'right', instant: true, onAction: () => respond.mutate({ id: w.id, response: 'CONFIRMED', comment: '' }) }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="block w-full rounded-md text-left">
        <div className="flex min-h-11 items-center gap-3">
          <Avatar><Barbell size={22} /></Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <p className="min-w-0 truncate font-semibold leading-snug">{w.title ?? 'Workout'}</p>
              <RowTag tone={response === 'CONFIRMED' ? 'good' : 'warn'}>{response === 'CONFIRMED' ? 'Done' : response === 'DISPUTED' ? 'Disputed' : 'To do'}</RowTag>
            </div>
            <p className="mt-1 truncate text-xs text-[var(--text-faint)]">{shortDate(w.session_date)} · {n} {n === 1 ? 'exercise' : 'exercises'}</p>
          </div>
          <CaretDown size={16} aria-hidden="true" className={`shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-3 pl-14">
          <ul className="flex flex-col gap-1 text-sm">
            {[...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order).map((e) => (
              <li key={e.id}>{e.exercise_name}{e.sets ? ` · ${e.sets} x ${e.reps ?? '?'}` : ''}{e.weight_kg ? ` · ${e.weight_kg} kg` : ''}</li>
            ))}
          </ul>
          {w.trainer_notes && <p className="text-sm text-muted-foreground">{w.trainer_notes}</p>}
          {response === 'CONFIRMED' && w.workout_confirmations[0]?.responded_at && <p className="text-sm text-muted-foreground">Completed {shortDate(w.workout_confirmations[0].responded_at)}</p>}
          {!response && <Respond id={w.id} />}
        </div>
      )}
    </ListRow>
  )
}

/** The week in one tile: seven dots (filled on the days you came, today ringed) and the totals beside them. */
function WeekCard({ days, today, monday, time, done, sent }: { days: Set<string>; today: string; monday: string; time: string; done: number; sent: number }) {
  return (
    <section aria-label="This week" className={`tile rounded-[var(--radius-lg)] p-4 ${TONE.refBlue}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-extrabold">This week</h2>
        <p className="text-base font-bold tabular-nums">{days.size} of 7 days · {time}</p>
      </div>
      <ol className="mt-3 flex justify-between" aria-label={`Came in on ${days.size} of 7 days`}>
        {DAY_LETTERS.map((d, i) => {
          const date = addDays(monday, i)
          return (
            <li key={date} className="flex flex-col items-center gap-1">
              <span aria-hidden="true" className={`size-9 rounded-full ${days.has(date) ? 'bg-[var(--occ-fg)]' : 'bg-black/15'} ${date === today ? 'ring-2 ring-[var(--occ-fg)] ring-offset-2 ring-offset-[var(--ref-blue)]' : ''}`} />
              <span className="text-sm font-semibold">{d}</span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 text-base font-semibold">{sent ? `${done} of ${sent} workouts done` : 'No workouts sent this week'}</p>
    </section>
  )
}

/** The workouts waiting for you, one big card at a time. Swipe sideways (or use the arrows) to change workout; each has its two answers right there. */
function NextUp({ list }: { list: Workout[] }) {
  const [i, setI] = useState(0)
  const card = useRef<HTMLElement>(null)
  const from = useRef<{ x: number; y: number } | null>(null)
  const at = Math.min(i, list.length - 1)
  const w = list[at]
  const go = (step: 1 | -1) => {
    const next = at + step
    if (next < 0 || next >= list.length) return
    setI(next)
    // The new card slides in from the side it was swiped from; plain fade when motion is reduced.
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    card.current?.animate(
      [{ transform: calm ? 'none' : `translateX(${step * 32}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 220, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
    )
  }
  if (!w) return null
  const exercises = [...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order)
  return (
    <section
      ref={card}
      data-no-swipe
      aria-label={`Workout ${at + 1} of ${list.length}`}
      onTouchStart={(e) => { const t = e.touches[0]; from.current = { x: t.clientX, y: t.clientY } }}
      onTouchEnd={(e) => {
        const s = from.current
        from.current = null
        if (!s) return
        const t = e.changedTouches[0]
        const dx = t.clientX - s.x
        if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(t.clientY - s.y) * 1.5) go(dx < 0 ? 1 : -1)
      }}
      className={`tile flex flex-col gap-3 rounded-[var(--radius-lg)] p-4 ${TONE.refLilac}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold">To do · {shortDate(w.session_date)}</p>
          <h2 className="mt-1 text-2xl font-black leading-tight">{w.title ?? 'Workout'}</h2>
        </div>
        {list.length > 1 && (
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" aria-label="Previous workout" disabled={at === 0} onClick={() => go(-1)} className="grid size-11 place-items-center rounded-full bg-black/10 disabled:opacity-40"><CaretLeft size={20} weight="bold" aria-hidden="true" /></button>
            <span className="min-w-12 text-center text-base font-bold tabular-nums" aria-live="polite">{at + 1} of {list.length}</span>
            <button type="button" aria-label="Next workout" disabled={at === list.length - 1} onClick={() => go(1)} className="grid size-11 place-items-center rounded-full bg-black/10 disabled:opacity-40"><CaretRight size={20} weight="bold" aria-hidden="true" /></button>
          </div>
        )}
      </div>
      <ul className="flex flex-col gap-2">
        {exercises.slice(0, 3).map((e) => (
          <li key={e.id} className="flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-black/10 px-4 text-base font-semibold">
            <span className="min-w-0 truncate">{e.exercise_name}</span>
            <span className="shrink-0 tabular-nums">{e.sets ? `${e.sets} x ${e.reps ?? '?'}` : ''}</span>
          </li>
        ))}
        {exercises.length > 3 && <li className="px-2 text-base font-semibold">+{exercises.length - 3} more in the list below</li>}
      </ul>
      {w.trainer_notes && <p className="text-base">{w.trainer_notes}</p>}
      <Respond key={w.id} id={w.id} onFill />
    </section>
  )
}

/** Home tile: leads with what is waiting for you ("6 left"); once nothing waits it shows workouts done this week. Opens Workouts. */
export function WorkoutsCard() {
  const query = useMyWorkouts()
  const monday = mondayOf(todayIst())
  const sunday = addDays(monday, 6)
  const rows = query.data ?? []
  const done = rows.filter((w) => w.session_date >= monday && w.session_date <= sunday && w.workout_confirmations[0]?.response === 'CONFIRMED').length
  const waiting = rows.filter((w) => !w.workout_confirmations[0]).length
  return (
    <StatTile
      label={waiting ? 'Workouts left' : 'Workouts done'}
      value={query.isError ? '–' : String(waiting || done)}
      loading={query.isPending}
      note={query.isError ? 'Couldn’t load' : waiting ? `${done} done this week` : 'This week'}
      to="/member/workouts"
      className={`tile-hero h-full ${TONE.refLilac}`}
    />
  )
}

export default function WorkoutsPage() {
  const query = useMyWorkouts()
  const today = todayIst()
  const monday = mondayOf(today)
  const sunday = addDays(monday, 6)
  const visits = useMyAttendanceRange(monday, sunday)
  const rows = query.data ?? []
  const days = new Set((visits.data ?? []).map((v) => istParts(v.check_in).date))
  const minutes = Math.round((visits.data ?? []).reduce((sum, v) => sum + ((v.check_out ? Date.parse(v.check_out) : Date.now()) - Date.parse(v.check_in)) / 60000, 0))
  const time = minutes >= 60 ? `${Math.floor(minutes / 60)} hr ${String(minutes % 60).padStart(2, '0')} min` : `${minutes} min`
  const sent = rows.filter((w) => w.session_date >= monday && w.session_date <= sunday)
  const done = sent.filter((w) => w.workout_confirmations[0]?.response === 'CONFIRMED').length
  const pending = rows.filter((w) => !w.workout_confirmations[0])
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Workouts</h1>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-4">
          {pending.length > 0 && <NextUp list={pending} />}
          <WeekCard days={days} today={today} monday={monday} time={visits.isPending ? '–' : time} done={done} sent={sent.length} />
        </div>
        <QueryList query={query} emptyTitle="No workouts yet" emptyHint="Workouts your trainer assigns show up here. Mark each one done when you finish.">
          {(list) => <ListCard title="All workouts" pageSize={5}>{list.map((w) => <WorkoutRow key={w.id} w={w} />)}</ListCard>}
        </QueryList>
      </div>
      <ComingLater />
    </>
  )
}
