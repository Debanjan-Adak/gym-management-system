/** Every typed word, in any order, against the exercise name and its muscle group. Case does not count. */
export function searchExercises<T extends { name: string; muscle_group: string | null }>(list: T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return list.filter((e) => {
    const text = `${e.name} ${e.muscle_group ?? ''}`.toLowerCase()
    return words.every((w) => text.includes(w))
  })
}
