import { formatPr, score, type ExerciseGroup, type PrInput, type Unit } from './pr-api'
import { goalOf } from './pr-goal'

export type News = { name: string; best: string; line: string }

/** Why a saved record is worth a cheer: the goal reached, the old best beaten, or the first one for this exercise. Null when it is none of these. */
export function newsOf(name: string, unit: Unit, pr: PrInput, before?: Pick<ExerciseGroup, 'best' | 'prs'>): News | null {
  const best = formatPr(unit, pr)
  if (!before?.best) return { name, best, line: 'First record' }
  const goal = goalOf(unit, before.prs)
  if (goal && !goal.reached && (pr[goal.measure] ?? 0) >= goal.goal) return { name, best, line: 'Goal reached' }
  return score(unit, pr) > score(unit, before.best) ? { name, best, line: `Was ${formatPr(unit, before.best)}` } : null
}
