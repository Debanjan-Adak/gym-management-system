import { Barbell, BowlFood, CaretDown, ForkKnife, type Icon } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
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

function Respond({ id }: { id: string }) {
  const respond = useRespond()
  const [disputing, setDisputing] = useState(false)
  const [comment, setComment] = useState('')
  const btn = 'min-h-11 rounded-full border px-4 text-sm font-medium hover:bg-foreground/10 disabled:opacity-50'
  return (
    <div className="flex flex-col gap-2">
      {!disputing ? (
        <div className={buttonRow}>
          <button type="button" disabled={respond.isPending} onClick={() => respond.mutate({ id, response: 'CONFIRMED', comment: '' })} className="min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground disabled:opacity-50">
            {respond.isPending ? <><Spinner />Saving…</> : 'I did this'}
          </button>
          <button type="button" onClick={() => setDisputing(true)} className={btn}>Not right</button>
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
            <button type="submit" disabled={comment.trim().length < 3 || respond.isPending} className="min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-accent-foreground disabled:opacity-50">Send reply</button>
            <button type="button" onClick={() => setDisputing(false)} className={btn}>Back</button>
          </div>
        </form>
      )}
      {respond.isError && <p role="alert" className="text-sm text-[var(--danger)]">Couldn&apos;t save. Try again.</p>}
    </div>
  )
}

// AI features are not built yet (owner decision): each shows the Under construction sticker and what it will do. No sample content.
function Soon({ Icon, title, line }: { Icon: Icon; title: string; line: string }) {
  return (
    <div className="flex items-start gap-3 rounded-[var(--radius-lg)] border border-dashed bg-card p-4">
      <Icon size={22} className="mt-1 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold leading-tight">{title}</h2>
          <UnderConstruction />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{line}</p>
      </div>
    </div>
  )
}

function ComingLater() {
  return (
    <section aria-label="Coming later" className="mt-6 grid gap-[var(--tile-gap)] lg:grid-cols-3">
      <Soon Icon={Barbell} title="Monthly AI workout plan" line="A new workout plan each month" />
      <Soon Icon={BowlFood} title="Monthly AI diet chart" line="A new diet chart each month" />
      <Soon Icon={ForkKnife} title="Meal log & nutrition check" line="Log 4 meals a day for a nutrition check" />
    </section>
  )
}

type Workout = NonNullable<ReturnType<typeof useMyWorkouts>['data']>[number]

/** One workout: name, date and exercise count on a line; tap to see the exercises, notes and the confirm buttons. */
function WorkoutRow({ w }: { w: Workout }) {
  const [open, setOpen] = useState(false)
  const response = w.workout_confirmations[0]?.response
  const n = w.workout_exercises.length
  return (
    <ListRow className="!py-3">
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

/** The week as seven dots: filled on the days you came, today ringed. */
function WeekCard({ days, today, monday }: { days: Set<string>; today: string; monday: string }) {
  return (
    <section aria-label="This week" className="rounded-[var(--radius-lg)] border bg-card p-4">
      <h2 className="mb-4 text-lg font-extrabold">This week</h2>
      <ol className="flex justify-between" aria-label={`Came in on ${days.size} of 7 days`}>
        {DAY_LETTERS.map((d, i) => {
          const date = addDays(monday, i)
          return (
            <li key={date} className="flex flex-col items-center gap-2">
              <span aria-hidden="true" className={`size-9 rounded-full ${days.has(date) ? 'bg-[var(--occ-low-bg)]' : 'bg-secondary'} ${date === today ? 'ring-2 ring-foreground ring-offset-2 ring-offset-[var(--surface)]' : ''}`} />
              <span className="text-xs text-muted-foreground">{d}</span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** Home tile: workouts confirmed this week; the footer says how many are waiting for you. Opens Workouts. */
export function WorkoutsCard() {
  const query = useMyWorkouts()
  const monday = mondayOf(todayIst())
  const sunday = addDays(monday, 6)
  const rows = query.data ?? []
  const done = rows.filter((w) => w.session_date >= monday && w.session_date <= sunday && w.workout_confirmations[0]?.response === 'CONFIRMED').length
  const waiting = rows.filter((w) => !w.workout_confirmations[0]).length
  return (
    <StatTile
      label="Workouts done"
      value={query.isError ? '–' : String(done)}
      loading={query.isPending}
      note={query.isError ? 'Couldn’t load' : waiting ? `${waiting} to confirm` : 'This week'}
      to="/member/workouts"
      className={`tile-hero h-full ${TONE.yellow}`}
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
  const waiting = rows.filter((w) => !w.workout_confirmations[0]).length
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">Workouts</h1>
      <div className="grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-4">
        <StatTile label="Days in the gym" value={visits.isPending ? '–' : String(days.size)} loading={visits.isPending} note="Of 7 this week" className={TONE.success} />
        <StatTile label="Workouts done" value={String(done)} loading={query.isPending} note={sent.length ? `Of ${sent.length} sent this week` : 'None sent this week'} className={TONE.yellow} />
        <StatTile label="Time in the gym" value={time} loading={visits.isPending} note="This week" className={TONE.sand} />
        <StatTile label="To confirm" value={String(waiting)} loading={query.isPending} note={waiting ? 'Waiting for you' : 'All caught up'} className={waiting ? TONE.accent : TONE.paper} />
        <div className="col-span-2 lg:col-span-4 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-4">
          <div className="mb-4 lg:mb-0"><WeekCard days={days} today={today} monday={monday} /></div>
          <QueryList query={query} emptyTitle="No workouts yet" emptyHint="Workouts your trainer assigns show up here. Mark each one done when you finish.">
            {(list) => <ListCard>{list.map((w) => <WorkoutRow key={w.id} w={w} />)}</ListCard>}
          </QueryList>
        </div>
      </div>
      <ComingLater />
    </>
  )
}
