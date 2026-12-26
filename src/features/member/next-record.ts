import { Medal, Target, type Icon } from '@phosphor-icons/react'
import { daysBetween, todayIST } from './dates'
import { formatPr, type ExerciseGroup } from './pr-api'
import { formatGoal, goalOf } from './pr-goal'

export type NextRecord = { g: ExerciseGroup; label: string; icon: Icon; words: string; line: string }

/** What to go for next: a goal the member set, otherwise the record to beat on the exercise logged last. Null before the first record. */
export function nextRecord(list: ExerciseGroup[]): NextRecord | null {
  const latest = (g: ExerciseGroup) => g.prs[0].achieved_on
  const groups = list.filter((g) => g.best).sort((a, b) => latest(b).localeCompare(latest(a)))
  for (const g of groups) {
    const goal = goalOf(g.exercise.unit, g.prs)
    if (goal && !goal.reached) return { g, label: 'Your goal', icon: Target, words: formatGoal(goal.measure, goal.goal), line: `${g.exercise.name}, ${formatGoal(goal.measure, goal.left)} to go` }
  }
  const g = groups[0]
  if (!g?.best) return null
  // A best from the last two days is news; after that it is the one to beat.
  const fresh = g.prs.length > 1 && daysBetween(g.best.achieved_on, todayIST()) <= 2
  return { g, label: fresh ? 'New record' : 'Beat your record', icon: Medal, words: formatPr(g.exercise.unit, g.best), line: g.exercise.name }
}
