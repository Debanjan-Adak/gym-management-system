import { formatPr, score, type Pr, type Unit } from './pr-api'

/** What a goal counts: kg, or reps for a record without weight, seconds, or metres. */
export type Measure = 'weight_kg' | 'reps' | 'duration_seconds' | 'distance_m'

export const measureOf = (unit: Unit, p: Pick<Pr, 'weight_kg'>): Measure =>
  unit === 'TIME' ? 'duration_seconds' : unit === 'DISTANCE' ? 'distance_m' : p.weight_kg ? 'weight_kg' : 'reps'

/** "60 kg", "12 reps", "2 min 00 s", "5 km". */
export function formatGoal(measure: Measure, value: number) {
  if (measure === 'weight_kg') return `${value} kg`
  if (measure === 'reps') return `${value} ${value === 1 ? 'rep' : 'reps'}`
  const p = { weight_kg: null, reps: null, duration_seconds: null, distance_m: null, [measure]: value }
  return formatPr(measure === 'duration_seconds' ? 'TIME' : 'DISTANCE', p)
}

/** The goal of an exercise and how far off it is. The record that holds it says what it counts. */
export function goalOf(unit: Unit, prs: Pr[]) {
  const [holder] = prs.filter((p) => p.goal).sort((a, b) => score(unit, b) - score(unit, a))
  if (!holder?.goal) return null
  const measure = measureOf(unit, holder)
  const best = Math.max(...prs.map((p) => p[measure] ?? 0))
  const left = Math.max(0, +(holder.goal - best).toFixed(2))
  return { goal: holder.goal, measure, left, reached: left === 0 }
}
