/** The plain rules behind the workout form: what it fills in by itself, and what the + and − buttons do. */

export type ExerciseRow = { exercise_name: string; sets: string; reps: string; weight_kg: string }
export type CatalogueItem = { name: string; muscle_group: string | null; unit: string }
type SavedExercise = { exercise_name: string; exercise_order: number; sets: number | null; reps: string | null; weight_kg: number | null }
export type SavedWorkout = { member_user_id: string | null; created_at?: string; workout_exercises: SavedExercise[] }

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export const toRow = (e: SavedExercise): ExerciseRow => ({
  exercise_name: e.exercise_name, sets: e.sets ? String(e.sets) : '', reps: e.reps ?? '', weight_kg: e.weight_kg ? String(e.weight_kg) : '',
})

/** A new exercise starts from what this client was last given for it, or 3 sets of 10. `workouts` is newest first. */
export function startingRow(name: string, unit: string | undefined, memberId: string | undefined, workouts: SavedWorkout[]): ExerciseRow {
  const last = workouts.filter((w) => w.member_user_id === memberId).flatMap((w) => w.workout_exercises).find((e) => same(e.exercise_name, name))
  if (last) return { ...toRow(last), exercise_name: name }
  return { exercise_name: name, sets: unit === 'DISTANCE' ? '1' : '3', reps: unit === 'TIME' ? '30 sec' : unit === 'DISTANCE' ? '10 min' : '10', weight_kg: '' }
}

/** "Chest and back", from the exercises picked. Three or more muscle groups is a full body day. */
export function suggestTitle(rows: ExerciseRow[], catalogue: CatalogueItem[]): string {
  const groups = [...new Set(rows.map((r) => catalogue.find((c) => same(c.name, r.exercise_name))?.muscle_group).filter((g): g is string => !!g))]
  if (groups.length === 0) return 'Workout'
  return groups.length > 2 ? 'Full body' : groups.map((g, i) => (i ? g.toLowerCase() : g)).join(' and ')
}

/** One tap on + or −. Words after the number stay ("30 sec" to "35 sec"); a range such as "8-12" cannot be stepped, so null. */
export function step(value: string, by: number, min: number): string | null {
  if (value.trim() === '') return by > 0 ? String(Math.max(min, by)) : null
  const m = /^(\d+(?:\.\d+)?)(\s*[a-z]+)?$/i.exec(value.trim())
  if (!m) return null
  const next = Number(m[1]) + by * (m[2] ? 5 : 1)
  if (next < min || (next === 0 && min === 0 && Number(m[1]) === 0)) return null
  return next === 0 ? '' : `${next}${m[2] ?? ''}`
}

/** Who a workout goes to. A draft saved for one client goes to that client or nobody; a trainer's only client needs no picking. */
export function sendTo(clientIds: string[], picked: string[], fixed?: string): string[] {
  if (fixed) return clientIds.filter((id) => id === fixed)
  return clientIds.length === 1 ? clientIds : picked.filter((id) => clientIds.includes(id))
}

/** What still has to be filled in, as one short line; null when it can be saved. Who it goes to is asked last. */
export function missing(rows: ExerciseRow[], title: string): string | null {
  if (rows.length === 0) return 'Add an exercise'
  if (title.trim().length < 2) return 'Give it a name'
  const bad = rows.find((r) => (r.sets && !/^[1-9]\d?$/.test(r.sets)) || (r.weight_kg && !/^\d{1,3}(\.\d{1,2})?$/.test(r.weight_kg)))
  return bad ? `Check the numbers for ${bad.exercise_name}` : null
}
