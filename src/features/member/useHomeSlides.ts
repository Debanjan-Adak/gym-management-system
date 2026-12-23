import { useSyncExternalStore } from 'react'
import { useFeed } from '../community/community-api'
import { useHealthProfile } from '../health/health-api'
import { add, nutrientsOf, useDayLog, useMyTarget, ZERO } from '../nutrition/nutrition-api'
import { useClosures } from '../owner/closures-api'
import { addDays } from '../owner/ist'
import { goalProgress } from '../progress/goal'
import { useMeasurements } from '../progress/progress-api'
import { isoWeekday, useClosedWeekdays } from '../public/api'
import { useMyAttendance, useMySubscriptions, useUserId, useYogaOnly, pickCurrent } from './api'
import { visitDate } from './attendance-stats'
import { todayIST } from './dates'
import { homeSlides, nextClosure } from './home-slides'
import { useMembershipUrgent } from './MembershipCard'
import { useMyPrs } from './pr-api'
import { useUpcomingSessions } from './UpcomingSessions'

const REDUCED = '(prefers-reduced-motion: reduce)'
const watchMotion = (onChange: () => void) => {
  const query = window.matchMedia(REDUCED)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Today at the gym: the open visit, a trainer session still to come, or the last finished visit. */
export function useToday() {
  const visits = useMyAttendance()
  const sessions = useUpcomingSessions()
  const today = todayIST()
  const open = visits.data?.find((v) => v.status === 'ACTIVE')
  const session = sessions.data?.find((s) => visitDate(s.starts_at) === today && Date.parse(s.ends_at) > Date.now())
  const last = visits.data?.find((v) => v.status === 'COMPLETED' && v.check_out && visitDate(v.check_in) === today)
  const state = open ? 'in' as const : session ? 'session' as const : last ? 'done' as const : null
  return { state, open, session, last, loading: visits.isPending || sessions.isPending }
}

/** The days the gym is closed, when that is today or within a week. */
export function useNextClosure() {
  const today = todayIST()
  const weekly = useClosedWeekdays()
  // Three weeks, so a long holiday still shows the day the gym opens again.
  const holidays = useClosures(today, addDays(today, 21))
  return {
    closure: nextClosure(holidays.data ?? new Map(), (d) => weekly.has(isoWeekday(d)), today),
    loading: holidays.isPending,
  }
}

/** Calories still to eat today to reach the goal; null without a goal. */
export function useCaloriesLeft() {
  const target = useMyTarget(useUserId())
  const log = useDayLog(todayIST())
  const goal = target.data?.target?.kcal
  const eaten = (log.data ?? []).reduce((s, r) => (r.foods ? add(s, nutrientsOf(r.foods, Number(r.grams))) : s), ZERO).kcal
  return { goal, left: goal && log.isSuccess ? Math.round(goal - eaten) : null, loading: target.isPending || log.isPending }
}

/** The way to the goal weight; null without a goal or a weighing. */
export function useWeightGoal() {
  const userId = useUserId()
  const health = useHealthProfile(userId)
  const readings = useMeasurements(userId)
  const goal = health.data?.target_weight_kg
  const weights = (readings.data ?? []).flatMap((r) => (r.weight_kg == null ? [] : [Number(r.weight_kg)]))
  return {
    goal: goal == null ? null : Number(goal),
    progress: goal == null || !weights.length ? null : goalProgress(weights[0], weights[weights.length - 1], Number(goal)),
    left: goal == null || !weights.length ? 0 : Math.abs(Math.round((weights[weights.length - 1] - Number(goal)) * 10) / 10),
    loading: health.isPending || readings.isPending,
    unfilled: health.isSuccess && !health.data,
  }
}

/** The Home top card's slides from the member's own data. `loading` holds the card back, so slides never pop in one by one. */
export function useHomeSlides() {
  const yoga = useYogaOnly()
  const urgent = useMembershipUrgent()
  const subs = useMySubscriptions()
  const feed = useFeed()
  const today = useToday()
  const { closure, loading: closureLoading } = useNextClosure()
  const calories = useCaloriesLeft()
  const weight = useWeightGoal()
  const records = useMyPrs()
  const reducedMotion = useSyncExternalStore(watchMotion, () => window.matchMedia(REDUCED).matches)
  return {
    loading: subs.isPending || feed.isPending || today.loading || closureLoading || calories.loading || weight.loading || records.isPending,
    ...homeSlides({
      today: today.state,
      closed: closure ? (closure.now ? 'today' : 'soon') : null,
      // A failed load still gets the slide: the card says so and offers a retry.
      hasMembership: subs.isError || !!pickCurrent(subs.data ?? []),
      urgent,
      needsHealth: weight.unfilled,
      hasFoodGoal: calories.left !== null && calories.left > 0,
      hasRecord: !yoga && records.isSuccess,
      hasWeightGoal: !!weight.progress && !weight.progress.reached,
      hasBoard: !yoga,
      hasPost: !!feed.data?.length,
      newPost: Date.now() - Date.parse(feed.data?.[0]?.published_at ?? '1970-01-01') < 2 * 86_400_000,
      reducedMotion,
    }),
  }
}
