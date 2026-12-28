// The numbers a journey picture may show. Only real ones: a figure that is missing or zero is never made.

export type FigureKey = 'since' | 'streak' | 'visits' | 'lift' | 'weight'
export type Figure = { key: FigureKey; value: string; unit: string; label: string }

/** What each figure is called on the chips that switch it on. */
export const FIGURE_NAMES: Record<FigureKey, string> = { since: 'Time', streak: 'Streak', visits: 'Visits', lift: 'Best lift', weight: 'Weight change' }

type Lift = { exercise: { name: string }; best: { weight_kg: number | null; reps: number | null } | null }
const reps = (n: number) => `${n} ${n === 1 ? 'rep' : 'reps'}`

/** The heaviest of the member's bests. */
export function liftOf(groups: Lift[]): Figure | null {
  const top = groups.filter((g) => Number(g.best?.weight_kg) > 0).sort((a, b) => Number(b.best!.weight_kg) - Number(a.best!.weight_kg))[0]
  if (!top) return null
  const n = top.best!.reps
  return { key: 'lift', value: String(Number(top.best!.weight_kg)), unit: 'kg', label: n ? `${top.exercise.name}, ${reps(n)}` : top.exercise.name }
}

/** A just-set record as formatPr words it ("80 kg × 5", "1 min 05 s"), split into its number and unit. */
export function recordFigure(name: string, best: string): Figure | null {
  const make = (value: string, unit: string, label = name): Figure => ({ key: 'lift', value, unit, label })
  const time = best.match(/^(\d+) min (\d\d) s$/)
  if (time) return make(`${time[1]}:${time[2]}`, 'min')
  const body = best.match(/^Bodyweight × (\d+)$/)
  if (body) return make(body[1], 'reps')
  const plain = best.match(/^([\d.]+) (kg|km|m|s)(?: × (\d+))?$/)
  if (!plain) return null
  return make(plain[1], plain[2], plain[3] ? `${name}, ${reps(Number(plain[3]))}` : name)
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

export function journeyFigures({ today, since, visits, streak, yoga, lift, weights }: {
  today: string; since: string | null; visits: number; streak: number; yoga: boolean; lift: Figure | null
  /** Every weight reading, oldest first. */
  weights: number[]
}): Figure[] {
  const out: Figure[] = []
  const days = since ? daysBetween(since, today) : 0
  if (days > 0) {
    const weeks = Math.floor(days / 7)
    out.push(days < 14
      ? { key: 'since', value: String(days), unit: days === 1 ? 'day' : 'days', label: 'since joining' }
      : { key: 'since', value: String(weeks), unit: 'weeks', label: 'since joining' })
  }
  if (streak > 0) out.push({ key: 'streak', value: String(streak), unit: '', label: yoga ? 'class streak' : 'day streak' })
  if (visits > 0) out.push({ key: 'visits', value: String(visits), unit: '', label: `${yoga ? 'yoga' : 'gym'} ${visits === 1 ? 'visit' : 'visits'}` })
  if (lift) out.push(lift)
  const change = weights.length > 1 ? Math.round((weights[weights.length - 1] - weights[0]) * 10) / 10 : 0
  if (change !== 0) out.push({ key: 'weight', value: `${change > 0 ? '+' : '−'}${Math.abs(change)}`, unit: 'kg', label: 'weight change' })
  return out
}
