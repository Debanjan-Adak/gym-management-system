/** Body order, the same every time, so people learn where each one is. */
const MUSCLES = ['Chest', 'Back', 'Shoulders', 'Arms', 'Core', 'Legs', 'Glutes', 'Full body', 'Cardio', 'Other']

/** One list for each muscle with something in it, in body order, its exercises by name. */
export function muscleLists<T extends { exercise: { name: string; muscle_group: string | null } }>(list: T[]) {
  const of = (g: T) => (MUSCLES.includes(g.exercise.muscle_group ?? '') ? g.exercise.muscle_group! : 'Other')
  return MUSCLES.flatMap((name) => {
    const mine = list.filter((g) => of(g) === name).sort((a, b) => a.exercise.name.localeCompare(b.exercise.name))
    return mine.length ? [{ name, list: mine }] : []
  })
}
