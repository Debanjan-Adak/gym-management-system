import { SlidePager } from '@/components/shared/SlidePager'
import { MeasureLine } from '../progress/MeasureLine'
import type { ExerciseGroup } from './pr-api'
import { measureOf } from './pr-goal'
import type { Tone } from '@/components/kit/types'

/** More pages than this and the dots stop helping. */
const MOST = 6
const TONES: Tone[] = ['orange', 'lilac', 'pink', 'yellow', 'blue', 'brown']
const round = (n: number) => Math.round(n * 100) / 100

/** One exercise's best for each day, oldest first, in the measure of its best record. */
function lineOf({ exercise, best, prs }: ExerciseGroup) {
  if (!best) return null
  const measure = measureOf(exercise.unit, best)
  const days = new Map<string, number>()
  for (const p of prs) if (p[measure]) days.set(p.achieved_on, Math.max(days.get(p.achieved_on) ?? 0, p[measure]))
  if (days.size < 2) return null
  const minutes = measure === 'duration_seconds' && Math.max(...days.values()) >= 120
  const [unit, per] = measure === 'weight_kg' ? ['kg', 1] : measure === 'reps' ? ['reps', 1] : measure === 'distance_m' ? ['km', 1000] : minutes ? ['min', 60] : ['s', 1]
  return { id: exercise.id, label: exercise.name, unit, best: round(Math.max(...days.values()) / per), points: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, value: round(v / per) })) }
}

/** How the records grew: a full-colour card for each exercise, a swipe goes to the next, the one logged last first. A line needs two days. */
export function RecordLines({ list }: { list: ExerciseGroup[] }) {
  const lines = list.flatMap((g) => lineOf(g) ?? []).sort((a, b) => b.points.at(-1)!.date.localeCompare(a.points.at(-1)!.date)).slice(0, MOST)
  if (lines.length === 0) return null
  return (
    <div className="kit-enter">
      <SlidePager label="Records over time" dots="below" pages={lines.map(({ id, ...line }, i) => ({
        key: id,
        // On a colour everything is ink: the line and the quiet words take the card's text colour.
        node: <div className={`kit-tone-${TONES[i]} kit-block rounded-[var(--radius-lg)] p-4 [--accent:var(--occ-fg)] [--text-muted:var(--occ-fg)]`}><MeasureLine {...line} swipes /></div>,
      }))} />
    </div>
  )
}
