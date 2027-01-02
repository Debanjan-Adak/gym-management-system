import { toast } from '@/lib/toast'
import { Barbell, CaretDown, Medal, CalendarCheck, CheckCircle } from '@phosphor-icons/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Block } from '@/components/kit/Block'
import { PageHead } from '@/components/kit/PageHead'
import { RowGroup } from '@/components/kit/RowGroup'
import { WeekDots } from '@/components/kit/WeekDots'
import { ListRow, Pager, RowTag, usePaged } from '@/components/shared/ListCard'
import { SectionTabs } from '@/components/shared/SectionTabs'
import { StatTile, TILE, TILE_LABEL, TONE } from '@/components/shared/StatTile'
import { optimistic, patch } from '@/lib/optimistic'
import { supabase } from '@/lib/supabase/client'
import { useMyAttendanceRange, useMyTrainer, useUserId, useYoga } from './api'
import { addDays, istParts, mondayOf, todayIst } from '../owner/ist'
import { shortDate } from './dates'
import { useWeekDays } from './ActivityCalendar'
import { useMyPrs } from './pr-api'
import { useWorkoutsToAnswer } from './workouts-waiting'
import { setsText } from './sets'
import { WorkoutDeck } from './WorkoutDeck'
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

const answerKey = (userId: string) => ['member', userId, 'workouts']

/** "Done": the workout moves to done at once, here, on Home and in the numbers on the menu. */
function useDone() {
  const userId = useUserId()
  const qc = useQueryClient()
  type W = { id: string; workout_confirmations: { response: string; member_comment?: string | null; responded_at?: string }[] }
  const mark = (old: W[], id: string) => old.map((w) => (w.id === id ? { ...w, workout_confirmations: [{ response: 'CONFIRMED', member_comment: null, responded_at: new Date().toISOString() }] } : w))
  return useMutation(optimistic(qc, {
    // complete_workout checks the workout is yours and stamps the time.
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('complete_workout', { p_session: id })
      if (error) throw error
      toast({ tone: 'done', title: 'Workout done' })
    },
    patches: [patch<W[], string>(answerKey(userId), mark), patch<W[], string>([...answerKey(userId), 'home'], mark), patch<number, string>([...answerKey(userId), 'to-answer'], (n) => Math.max(0, n - 1))],
    failed: 'Your workout was not marked done',
  }))
}

/** "Not right": goes to the trainer, so it counts only once the server has it. */
function useDispute() {
  const userId = useUserId()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, comment }: { id: string; comment: string }) => {
      const { error } = await supabase.from('workout_confirmations').insert({ workout_session_id: id, member_user_id: userId, response: 'DISPUTED', member_comment: comment || null })
      if (error) throw error
    },
    onSuccess: () => {
      toast({ tone: 'done', title: 'Reply sent' })
      return qc.invalidateQueries({ queryKey: answerKey(userId) })
    },
  })
}

function Respond({ id, onFill = false }: { id: string; onFill?: boolean }) {
  // On a coloured card the main button is black and the quiet one white, so both read on any fill.
  const main = btn('primary', onFill ? 'md' : 'sm', onFill ? '!bg-[var(--occ-fg)] !text-white' : '')
  const quiet = btn('secondary', onFill ? 'md' : 'sm', onFill ? '!border-transparent !bg-white !text-black hover:!bg-white/90' : '')
  const row = onFill ? 'grid grid-cols-2 gap-2' : buttonRow
  const done = useDone()
  const respond = useDispute()
  const [disputing, setDisputing] = useState(false)
  const [comment, setComment] = useState('')
  const [short, setShort] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      {!disputing ? (
        <div className={row}>
          <button type="button" onClick={() => done.mutate(id)} className={main}>
            Done
          </button>
          <button type="button" onClick={() => setDisputing(true)} className={quiet}>Not right</button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            const said = comment.trim()
            setShort(said.length < 3)
            if (said.length >= 3 && !respond.isPending) respond.mutate({ id, comment: said })
          }}
        >
          <label className="flex flex-col gap-1 text-base font-semibold">
            What was different?
            <input value={comment} onChange={(e) => { setComment(e.target.value); setShort(false) }} maxLength={300} enterKeyHint="send" autoComplete="off" aria-invalid={short} className={`h-12 w-full rounded-full border px-4 text-base font-normal ${onFill ? 'border-transparent bg-white text-black' : 'border-[var(--border-strong)] bg-background'}`} />
          </label>
          {short && <p role="alert" className={`text-base ${onFill ? 'font-bold' : 'text-[var(--danger)]'}`}>Write a few words first.</p>}
          <div className={row}>
            <button type="submit" disabled={respond.isPending} className={main}>{respond.isPending ? <><Spinner />Sending…</> : 'Send reply'}</button>
            <button type="button" onClick={() => setDisputing(false)} className={quiet}>Back</button>
          </div>
        </form>
      )}
      {respond.isError && <p role="alert" className={`text-base ${onFill ? 'font-bold' : 'text-[var(--danger)]'}`}>Couldn’t save. Try again.</p>}
    </div>
  )
}

/** Workouts and personal records share one place: a tab for each. Yoga plans have no Workouts page, so no tabs. */
export function WorkoutSections() {
  const { yoga } = useYoga()
  const count = useWorkoutsToAnswer(!yoga)
  if (yoga) return null
  return <SectionTabs sections={[{ title: 'Training', items: [{ to: '/member/workouts', label: 'Workouts', count }, { to: '/member/records', label: 'Records' }] }]} />
}

export type Workout = NonNullable<ReturnType<typeof useMyWorkouts>['data']>[number]

/** One workout: name, date and exercise count on a line; tap to see the exercises, notes and the confirm buttons. */
function WorkoutRow({ w }: { w: Workout }) {
  const [open, setOpen] = useState(false)
  const done = useDone()
  const trainer = useMyTrainer().data?.display_name
  const response = w.workout_confirmations[0]?.response
  const n = w.workout_exercises.length
  return (
    <ListRow className="kit-tone-ink kit-card !rounded-[var(--radius-md)] !bg-[var(--kit-bg)] !p-0" swipe={response ? undefined : { label: 'Done', side: 'right', onAction: () => done.mutate(w.id) }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex min-h-[4.5rem] w-full items-center gap-3 rounded-[inherit] px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block break-words text-base font-bold leading-6">{w.title ?? 'Workout'}</span>
          <span className="kit-note block text-base leading-6">{shortDate(w.session_date)}, <span className="whitespace-nowrap">{n} {n === 1 ? 'exercise' : 'exercises'}</span></span>
        </span>
        <RowTag tone={response === 'CONFIRMED' ? 'good' : 'warn'}>{response === 'CONFIRMED' ? 'Done' : response === 'DISPUTED' ? 'Disputed' : 'To do'}</RowTag>
        <CaretDown size={20} weight="bold" aria-hidden="true" className={`kit-note shrink-0 transition-transform duration-[var(--dur-fast)] ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="flex flex-col gap-4 px-4 pb-4">
          <ul className="flex flex-col text-base">
            {[...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order).map((e) => (
              <li key={e.id} className="flex items-baseline justify-between gap-4 border-t border-[var(--border-strong)] py-3">
                <span className="min-w-0 break-words font-semibold">{e.exercise_name}</span>
                <span className="kit-note shrink-0 tabular-nums">{[e.sets ? setsText(e) : '', e.weight_kg ? `${e.weight_kg} kg` : ''].filter(Boolean).join(', ')}</span>
              </li>
            ))}
          </ul>
          {w.trainer_notes && <p className="kit-note text-base">{trainer ?? 'Trainer'}: {w.trainer_notes}</p>}
          {response === 'CONFIRMED' && w.workout_confirmations[0]?.responded_at && <p className="kit-note text-base">Completed {shortDate(w.workout_confirmations[0].responded_at)}</p>}
          {!response && <Respond id={w.id} />}
        </div>
      )}
    </ListRow>
  )
}

/** Home tile: the next workout waiting for you, with its first three exercises; once nothing waits it shows workouts
 *  done this week. Opens Workouts. */
export function WorkoutsCard() {
  const query = useMyWorkouts()
  const monday = mondayOf(todayIst())
  const sunday = addDays(monday, 6)
  const rows = query.data ?? []
  const done = rows.filter((w) => w.session_date >= monday && w.session_date <= sunday && w.workout_confirmations[0]?.response === 'CONFIRMED').length
  const next = rows.find((w) => !w.workout_confirmations[0])
  if (next) {
    const exercises = [...next.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order)
    return (
      <Link to="/member/workouts" className={`${TILE} tile-hero h-full gap-2 ${TONE.refLilac}`}>
        <p className={TILE_LABEL}>Next workout</p>
        <p className="break-words text-lg font-black leading-tight">{next.title ?? 'Workout'}</p>
        <ul className="divide-y divide-current/20">
          {exercises.slice(0, 3).map((e) => (
            <li key={e.id} className="py-2">
              <p className="break-words text-base font-semibold leading-snug">{e.exercise_name}</p>
              {e.sets ? <p className="text-base tabular-nums">{setsText(e)}</p> : null}
            </li>
          ))}
        </ul>
        {exercises.length > 3 && <p className="text-base font-bold">+{exercises.length - 3} more</p>}
      </Link>
    )
  }
  return (
    <StatTile
      label="Workouts done"
      value={query.isLoadingError ? '–' : String(done)}
      loading={query.isPending}
      note={query.isLoadingError ? 'Couldn’t load' : 'This week'}
      to="/member/workouts"
      className={`tile-hero h-full ${TONE.refLilac}`}
    />
  )
}

/** Every workout sent to you; tap one for its exercises. */
function AllWorkouts({ query }: { query: ReturnType<typeof useMyWorkouts> }) {
  const paged = usePaged(query.data ?? [], 5)
  if (query.isLoadingError) {
    return (
      <div role="alert" className="kit-tone-ink kit-card flex flex-col items-start gap-3 rounded-[var(--radius-lg)] p-4">
        <p className="text-base font-semibold">Couldn’t load. Try again.</p>
        <button type="button" onClick={() => query.refetch()} className={btn('secondary', 'lg')}>Try again</button>
      </div>
    )
  }
  return (
    <div>
      <RowGroup title="All workouts" count={paged.total} loading={query.isPending} empty="No workouts yet">
        {paged.rows.map((w) => <WorkoutRow key={w.id} w={w} />)}
      </RowGroup>
      <Pager page={paged.page} pages={paged.pages} total={paged.total} size={paged.size} onPage={paged.setPage} />
    </div>
  )
}

export default function WorkoutsPage() {
  const query = useMyWorkouts()
  const records = useMyPrs()
  const today = todayIst()
  const monday = mondayOf(today)
  const sunday = addDays(monday, 6)
  // The gym week is Monday to Friday, as in the streak.
  const visits = useMyAttendanceRange(monday, addDays(monday, 4))
  const rows = query.data ?? []
  const days = new Set((visits.data ?? []).map((v) => istParts(v.check_in).date))
  const minutes = Math.round((visits.data ?? []).reduce((sum, v) => sum + ((v.check_out ? Date.parse(v.check_out) : Date.now()) - Date.parse(v.check_in)) / 60000, 0))
  const time = minutes >= 60 ? `${Math.floor(minutes / 60)} hr ${String(minutes % 60).padStart(2, '0')} min` : `${minutes} min`
  const sent = rows.filter((w) => w.session_date >= monday && w.session_date <= sunday)
  const done = sent.filter((w) => w.workout_confirmations[0]?.response === 'CONFIRMED').length
  const pending = rows.filter((w) => !w.workout_confirmations[0])
  const recorded = records.data?.filter((g) => g.best).length
  const week = useWeekDays(days)
  return (
    <div>
      <PageHead title="Workouts" tabs={<WorkoutSections />} />
      <div className="flex flex-col gap-2 lg:grid lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-2">
          {pending.length > 0 ? <WorkoutDeck list={pending} answer={(id) => <Respond id={id} onFill />} /> : (
            <Block tone="orange" size="hero" label="Next workout" icon={Barbell} loading={query.isPending}
              note={query.isLoadingError ? 'Couldn’t load' : 'Nothing to do'} />
          )}
          <div className="grid grid-cols-2 gap-2">
            <Block tone="lilac" label="Records" icon={Medal} figure={recorded == null ? '–' : String(recorded)} loading={records.isPending} to="/member/records" />
            <Block tone="pink" icon={CheckCircle} label="Done this week" figure={query.isLoadingError ? '–' : String(done)} unit={query.isLoadingError ? undefined : `of ${sent.length}`} loading={query.isPending} />
          </div>
          <Block size="wide" icon={CalendarCheck} label="This week" loading={visits.isPending} figure={visits.isPending ? undefined : String(days.size)} unit={days.size === 1 ? 'day' : 'days'} note={visits.isPending ? undefined : time}
            visual={<WeekDots label="Days you came in" days={week} loading={visits.isPending} />} />
        </div>
        <AllWorkouts query={query} />
      </div>
    </div>
  )
}
