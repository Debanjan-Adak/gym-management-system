import { Barbell, CalendarX, CheckCircle, ForkKnife, Heartbeat, Medal, Scales, SignIn, Target, type Icon } from '@phosphor-icons/react'
import { lazy, Suspense, useState } from 'react'
import { Block } from '@/components/kit'
import { formatDuration } from '@/lib/format'
import { useNow } from '@/lib/useNow'
import { AddFoodSheet } from '../nutrition/AddFoodSheet'
import { addDays } from '../owner/ist'
import { AddRecords } from './AddRecords'
import { useUserId } from './api'
import { daysBetween, shortTime, timeRange, todayIST } from './dates'
import { formatPr, useMyPrs } from './pr-api'
import { formatGoal, goalOf } from './pr-goal'
import { SlideButton } from './SlideButton'
import { SlideWords } from './SlideWords'
import { useCaloriesLeft, useNextClosure, useToday, useWeightGoal } from './useHomeSlides'

// The Home cards that come and go with what is happening. Each says one thing and has one button.
// One colour for each kind, so two cards in a row never match: today green, closed yellow, plan orange, health pink, goals blue,
// leaderboard lilac, community brown.

const FirstFillSheet = lazy(async () => ({ default: (await import('../health/HealthProfile')).FirstFillSheet }))

const range = (from: string, to: string | null) => timeRange(from, to).replace('–', 'to')

/** In the gym now (the time so far), a trainer session later today, or how long today's visit was. */
export function TodaySlide() {
  const { state, open, session, last } = useToday()
  const now = useNow()
  if (state === 'in' && open) return (
    <Block tone="low" size="hero" icon={SignIn} label="You’re in" to="/member/attendance" className="kit-stack"
      figure={formatDuration(open.check_in, new Date(Math.max(now, Date.parse(open.check_in))).toISOString())}
      note={session ? `Training ${range(session.starts_at, session.ends_at)}` : `Since ${shortTime(open.check_in)}`}
      visual={<SlideButton>My visits</SlideButton>} />
  )
  if (state === 'session' && session) {
    const [clock, half] = shortTime(session.starts_at).split(/\s/)
    return (
      <Block tone="low" size="hero" icon={Barbell} label="Training today" to="/member/trainer" className="kit-stack"
        figure={clock} unit={half} note={`Until ${shortTime(session.ends_at)}`} visual={<SlideButton>My trainer</SlideButton>} />
    )
  }
  if (!last?.check_out) return null
  return (
    <Block tone="low" size="hero" icon={CheckCircle} label="Done for today" to="/member/attendance" className="kit-stack"
      figure={formatDuration(last.check_in, last.check_out)} note={range(last.check_in, last.check_out)} visual={<SlideButton>My visits</SlideButton>} />
  )
}

const dayName = new Intl.DateTimeFormat('en-IN', { weekday: 'long', timeZone: 'UTC' })
const dayDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const at = (d: string) => new Date(`${d}T00:00:00Z`)

/** The gym is closed today, or for a holiday this week. */
export function ClosedSlide({ to: link = '/member/attendance', button = 'See calendar' }: { to?: string; button?: string }) {
  const { closure } = useNextClosure()
  if (!closure) return null
  const { from, to, reason, opens, now } = closure
  const day = (d: string) => (d === addDays(todayIST(), 1) ? 'tomorrow' : `${dayName.format(at(d))}, ${dayDate.format(at(d))}`)
  const when = now ? 'Closed today' : from === to ? `Closed ${day(from)}` : `Closed ${dayDate.format(at(from))} to ${dayDate.format(at(to))}`
  return (
    <Block tone="yellow" size="hero" icon={CalendarX} label={reason ?? 'Gym closed'} to={link}
      visual={<SlideWords line={`Opens ${day(opens)}`} button={button}>{when}</SlideWords>} />
  )
}

/** The health form, still empty. It opens here, over Home. */
export function HealthSlide() {
  const userId = useUserId()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Block tone="pink" size="hero" icon={Heartbeat} label="Health" onOpen={() => setOpen(true)} visual={<SlideWords button="Fill in">Finish your health form</SlideWords>} />
      {open && <Suspense fallback={null}><FirstFillSheet memberId={userId} onClose={() => setOpen(false)} /></Suspense>}
    </>
  )
}

/** Calories left to today's goal, with the way to log food. */
export function FoodSlide() {
  const { left, goal } = useCaloriesLeft()
  const [adding, setAdding] = useState(false)
  if (left === null || !goal) return null
  return (
    <>
      <Block tone="blue" size="hero" icon={ForkKnife} label="Calorie goal" onOpen={() => setAdding(true)} className="kit-stack"
        figure={left.toLocaleString('en-IN')} unit="left" note={`of ${goal.toLocaleString('en-IN')} kcal`} visual={<SlideButton>Add food</SlideButton>} />
      <AddFoodSheet open={adding} onClose={() => setAdding(false)} day={todayIST()} />
    </>
  )
}

/** The goal closest at hand: one the member set, otherwise the record to beat on the exercise logged last. Its button logs a record.
 *  `here`: the same card at the top of Records, in black with an orange icon and button. */
export function RecordSlide({ here }: { here?: boolean }) {
  const [adding, setAdding] = useState(false)
  const groups = (useMyPrs().data ?? []).filter((g) => g.best)
  const latest = (g: (typeof groups)[number]) => g.prs[0].achieved_on
  groups.sort((a, b) => latest(b).localeCompare(latest(a)))
  const card = (label: string, icon: Icon, words: string, line?: string) => (
    <>
      <Block tone={here ? 'ink' : 'blue'} size="hero" icon={icon} label={label} onOpen={() => setAdding(true)} className={here ? '[&_.kit-label-icon]:text-accent' : ''} visual={<SlideWords line={line} button="Add a record">{words}</SlideWords>} />
      <AddRecords open={adding} onClose={() => setAdding(false)} />
    </>
  )
  for (const x of groups) {
    const goal = goalOf(x.exercise.unit, x.prs)
    if (goal && !goal.reached) return card('Your goal', Target, formatGoal(goal.measure, goal.goal), `${x.exercise.name}, ${formatGoal(goal.measure, goal.left)} to go`)
  }
  const g = groups[0]
  if (!g?.best) return card('Records', Medal, 'Set your first record')
  // A best from the last two days is news; after that it is the one to beat.
  const fresh = g.prs.length > 1 && daysBetween(g.best.achieved_on, todayIST()) <= 2
  return card(fresh ? 'New record' : 'Beat your record', Medal, formatPr(g.exercise.unit, g.best), g.exercise.name)
}

/** Kilos left to the goal weight. */
export function WeightSlide() {
  const { goal, left, progress } = useWeightGoal()
  if (!progress) return null
  return (
    <Block tone="blue" size="hero" icon={Scales} label="Goal weight" to="/member/progress" className="kit-stack" figure={String(left)} unit="kg to go" note={`Goal ${goal} kg`}
      visual={<SlideButton>See progress</SlideButton>} />
  )
}
