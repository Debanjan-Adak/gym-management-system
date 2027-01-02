export type Question = { title: string; body: string; confirm: string }

/** Saves, unless this save has something to agree to first: then it only asks. */
export function saveOrAsk<T>(v: T, ask: ((v: T) => Question | null) | undefined, save: (v: T) => void, setAsking: (q: Question & { v: T }) => void) {
  const question = ask?.(v)
  if (question) setAsking({ v, ...question })
  else save(v)
}
