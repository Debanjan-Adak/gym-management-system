// The numbers a journey picture may show. Only real ones: a figure that is missing or zero is never made.
import { visitDate } from '@/features/member/attendance-stats'

export type FigureKind = 'since' | 'streak' | 'best' | 'visits' | 'month' | 'hours' | 'lift' | 'weight'
export type Figure = { id: string; kind: FigureKind; value: string; unit: string; label: string }
/** As the attendance_sessions table holds it. */
export type Visit = { check_in: string; check_out: string | null; status: string }

type Lift = { exercise: { id: string; name: string }; best: { weight_kg: number | null } | null }
const lift = (id: string, value: string, unit: string, label: string): Figure => ({ id: `lift:${id}`, kind: 'lift', value, unit, label })

/** The heaviest bests, one per exercise. */
export function liftsOf(groups: Lift[], most = 3): Figure[] {
  return groups.filter((g) => Number(g.best?.weight_kg) > 0)
    .sort((a, b) => Number(b.best!.weight_kg) - Number(a.best!.weight_kg))
    .slice(0, most)
    .map((g) => lift(g.exercise.id, String(Number(g.best!.weight_kg)), 'kg', g.exercise.name))
}

/** A just-set record as formatPr words it ("80 kg × 5", "1 min 05 s"), split into its number and unit. */
export function recordFigure(name: string, best: string): Figure | null {
  const make = (value: string, unit: string) => lift('record', value, unit, name)
  const time = best.match(/^(\d+) min (\d\d) s$/)
  if (time) return make(`${time[1]}:${time[2]}`, 'min')
  const body = best.match(/^Bodyweight × (\d+)$/)
  if (body) return make(body[1], 'reps')
  const plain = best.match(/^([\d.]+) (kg|km|m|s)(?: × \d+)?$/)
  return plain ? make(plain[1], plain[2]) : null
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/** Whole hours inside. A visit staff had to close has no real leaving time, so it is not counted. */
export function hoursTrained(visits: Visit[]) {
  const ms = visits.reduce((sum, v) => sum + (v.check_out && v.status !== 'MANUALLY_CLOSED' ? Math.max(0, Date.parse(v.check_out) - Date.parse(v.check_in)) : 0), 0)
  return Math.floor(ms / 3_600_000)
}

export function journeyFigures({ today, since, visits, streak, best, yoga, lifts, weights }: {
  today: string; since: string | null; visits: Visit[]; streak: number; best: number; yoga: boolean; lifts: Figure[]
  /** Every weight reading, oldest first. */
  weights: number[]
}): Figure[] {
  const out: Figure[] = []
  const add = (kind: Exclude<FigureKind, 'lift'>, n: number, label: string, unit = '') => {
    if (n > 0) out.push({ id: kind, kind, value: String(n), unit, label })
  }
  const days = since ? daysBetween(since, today) : 0
  if (days < 14) add('since', days, 'since joining', days === 1 ? 'day' : 'days')
  else add('since', Math.floor(days / 7), 'since joining', 'weeks')
  add('streak', streak, yoga ? 'class streak' : 'day streak')
  add('best', best, 'best streak')
  add('visits', visits.length, visits.length === 1 ? 'visit' : 'visits')
  const month = visits.filter((v) => visitDate(v.check_in).startsWith(today.slice(0, 7))).length
  add('month', month, `${month === 1 ? 'visit' : 'visits'} this month`)
  const hours = hoursTrained(visits)
  add('hours', hours, `${hours === 1 ? 'hour' : 'hours'} trained`)
  out.push(...lifts)
  const change = weights.length > 1 ? Math.round((weights[weights.length - 1] - weights[0]) * 10) / 10 : 0
  if (change !== 0) out.push({ id: 'weight', kind: 'weight', value: `${change > 0 ? '+' : '−'}${Math.abs(change)}`, unit: 'kg', label: 'weight change' })
  return out
}

/** A record just set leads, in place of the older best for the same exercise. */
export const withRecord = (figures: Figure[], record: Figure) => [record, ...figures.filter((f) => !(f.kind === 'lift' && f.label === record.label))]

/** What is on the picture before the member chooses: three of these, the first one large. Never the body weight. */
export function usualPicks(figures: Figure[], first?: string): string[] {
  const order = ['lift:record', 'streak', 'visits', 'lift', 'hours', 'month', 'since', 'best']
  const ids = order.flatMap((o) => (o === 'lift' ? figures.filter((f) => f.kind === 'lift').slice(0, 1) : figures.filter((f) => f.id === o)).map((f) => f.id))
  return [...new Set([...(first && figures.some((f) => f.id === first) ? [first] : []), ...ids])].slice(0, 3)
}

/** Adds or takes off a stat, keeping the order picked. At the limit nothing more goes on. */
export function togglePick(picked: string[], id: string, limit: number) {
  if (picked.includes(id)) return picked.filter((p) => p !== id)
  return picked.length < limit ? [...picked, id] : picked
}
