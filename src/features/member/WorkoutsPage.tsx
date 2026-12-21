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
import { gsap } from '@/lib/motion'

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

function Respond({ id, onFill = false, onConfirm }: { id: string; onFill?: boolean; /** Replaces the plain save for "I did this" (the deck throws its card). */ onConfirm?: () => void }) {
  // On a coloured tile the quiet button is white with dark text, so it reads on any fill.
  const quiet = btn('secondary', 'sm', onFill ? '!border-transparent !bg-white !text-black hover:!bg-white/90' : '')
  const respond = useRespond()
  const [disputing, setDisputing] = useState(false)
  const [comment, setComment] = useState('')
  return (
    <div className="flex flex-col gap-2">
      {!disputing ? (
        <div className={buttonRow}>
          <button type="button" disabled={respond.isPending} onClick={() => (onConfirm ? onConfirm() : respond.mutate({ id, response: 'CONFIRMED', comment: '' }))} className={btn('primary', 'sm')}>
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
    <ListRow className="!py-3" swipe={response ? undefined : { label: 'Done', side: 'right', onAction: () => respond.mutate({ id: w.id, response: 'CONFIRMED', comment: '' }) }}>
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

const DECK_TILT = 12 // degrees at a full-width pull

/** The workouts waiting for you as a deck of cards, Tinder style: drag the top card and it tilts with your finger.
 *  Throw it right and the workout is marked done; throw it left to skip it to the back of the pile. The next card
 *  waits underneath. The buttons and arrows do the same without a swipe. */
function NextUp({ list: all }: { list: Workout[] }) {
  const [i, setI] = useState(0)
  // Workouts thrown right: hidden at once, before the list reloads; back again if the save fails.
  const [gone, setGone] = useState<string[]>([])
  const [failed, setFailed] = useState(false)
  const respond = useRespond()
  const list = all.filter((x) => !gone.includes(x.id))
  const card = useRef<HTMLElement>(null)
  const under = useRef<HTMLDivElement>(null)
  const doneStamp = useRef<HTMLSpanElement>(null)
  const skipStamp = useRef<HTMLSpanElement>(null)
  const start = useRef<{ x: number; t: number; moved: boolean } | null>(null)
  const dragEnd = useRef(0)
  const at = list.length ? Math.min(i, list.length - 1) : 0
  const w = list[at]
  const next = list.length > 1 ? list[(at + 1) % list.length] : undefined
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const width = () => card.current?.offsetWidth ?? 320
  /** Put the top card at x: it tilts, the stamp on the side it moves to fades in, and the card underneath rises. */
  const place = (x: number) => {
    const p = Math.min(1, Math.abs(x) / (width() * 0.35))
    gsap.set(card.current, { x, rotation: (x / width()) * DECK_TILT })
    gsap.set(doneStamp.current, { opacity: x > 0 ? p : 0 })
    gsap.set(skipStamp.current, { opacity: x < 0 ? p : 0 })
    gsap.set(under.current, { scale: 0.95 + 0.05 * p, y: 12 - 12 * p })
  }
  const home = () => gsap.to(card.current, { x: 0, rotation: 0, duration: calm() ? 0 : 0.5, ease: 'back.out(1.2)', onUpdate: () => place(Number(gsap.getProperty(card.current, 'x'))), onComplete: () => place(0) })
  /** The next card arrives: the top card is back in place, entering from the pile. */
  const arrive = () => {
    place(0)
    if (!calm()) gsap.fromTo(card.current, { scale: 0.95, y: 12 }, { scale: 1, y: 0, duration: 0.25, ease: 'power3.out' })
  }
  const skip = (step: 1 | -1 = 1) => setI((at + step + list.length) % list.length)
  const done = (id: string) => {
    setFailed(false)
    setGone((g) => [...g, id])
    respond.mutate({ id, response: 'CONFIRMED', comment: '' }, { onError: () => { setGone((g) => g.filter((x) => x !== id)); setFailed(true) } })
  }
  /** Throw the top card off to one side, then run what that side means. */
  const throwCard = (side: 1 | -1) => {
    if (!w) return
    const run = () => { if (side === 1) done(w.id); else skip(1); requestAnimationFrame(arrive) }
    if (calm()) { run(); return }
    gsap.to(card.current, { x: side * width() * 1.5, rotation: side * DECK_TILT * 2, duration: 0.3, ease: 'power2.out', onComplete: run })
  }
  const release = () => {
    const s = start.current
    start.current = null
    if (!s?.moved) return
    dragEnd.current = performance.now()
    const x = Number(gsap.getProperty(card.current, 'x'))
    const flick = Math.abs(x) / Math.max(1, performance.now() - s.t) > 0.6
    if (Math.abs(x) > width() * 0.35 || (flick && Math.abs(x) > 40)) throwCard(x > 0 ? 1 : -1); else home()
  }
  if (!w) return null
  const exercises = [...w.workout_exercises].sort((a, b) => a.exercise_order - b.exercise_order)
  const stamp = 'pointer-events-none absolute top-6 z-10 rounded-xl border-4 px-3 py-1 text-2xl font-black uppercase tracking-[0.08em]'
  return (
    <div className="relative isolate">
      {/* The next card in the pile, peeking out under the top one. */}
      {next && (
        <div ref={under} aria-hidden="true" style={{ transform: 'translateY(12px) scale(0.95)' }} className={`tile absolute inset-0 -z-10 rounded-[var(--radius-lg)] p-4 brightness-90 ${TONE.refLilac}`}>
          <p className="text-base font-semibold">To do · {shortDate(next.session_date)}</p>
          <p className="mt-1 text-2xl font-black leading-tight">{next.title ?? 'Workout'}</p>
        </div>
      )}
    <section
      ref={card}
      data-no-swipe
      aria-label={`Workout ${at + 1} of ${list.length}`}
      style={{ touchAction: 'pan-y', willChange: 'transform', transformOrigin: '50% 120%', userSelect: 'none' }}
      onPointerDown={(e) => {
        if ((e.pointerType === 'mouse' && e.button !== 0) || (e.target as HTMLElement).closest('input, textarea')) return
        gsap.killTweensOf(card.current)
        start.current = { x: e.clientX - Number(gsap.getProperty(card.current, 'x')), t: performance.now(), moved: false }
      }}
      onPointerMove={(e) => {
        const s = start.current
        if (!s) return
        const dx = e.clientX - s.x
        if (!s.moved && Math.abs(dx) < 8) return
        if (!s.moved) { s.t = performance.now(); try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ } }
        s.moved = true
        place(dx)
      }}
      onPointerUp={release}
      onPointerCancel={release}
      // A drag is not a tap: keep it from pressing a button on the card.
      onClickCapture={(e) => { if (start.current?.moved || performance.now() - dragEnd.current < 120) { e.preventDefault(); e.stopPropagation() } }}
      className={`tile relative flex flex-col gap-3 rounded-[var(--radius-lg)] p-4 ${TONE.refLilac}`}
    >
      <span ref={doneStamp} aria-hidden="true" style={{ opacity: 0, transform: 'rotate(-12deg)' }} className={`${stamp} left-4 border-[var(--occ-fg)] text-[var(--occ-fg)]`}>Done</span>
      <span ref={skipStamp} aria-hidden="true" style={{ opacity: 0, transform: 'rotate(12deg)' }} className={`${stamp} right-4 border-[var(--occ-fg)] text-[var(--occ-fg)]`}>Skip</span>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-semibold">To do · {shortDate(w.session_date)}</p>
          <h2 className="mt-1 text-2xl font-black leading-tight">{w.title ?? 'Workout'}</h2>
        </div>
        {list.length > 1 && (
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" aria-label="Previous workout" onClick={() => { skip(-1); requestAnimationFrame(arrive) }} className="grid size-11 place-items-center rounded-full bg-black/10"><CaretLeft size={20} weight="bold" aria-hidden="true" /></button>
            <span className="min-w-12 text-center text-base font-bold tabular-nums" aria-live="polite">{at + 1} of {list.length}</span>
            <button type="button" aria-label="Skip to next workout" onClick={() => throwCard(-1)} className="grid size-11 place-items-center rounded-full bg-black/10"><CaretRight size={20} weight="bold" aria-hidden="true" /></button>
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
      <Respond key={w.id} id={w.id} onFill onConfirm={() => throwCard(1)} />
      {failed && <p role="alert" className="text-base font-semibold">Couldn&apos;t save that one. It&apos;s back in the pile.</p>}
    </section>
    </div>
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
