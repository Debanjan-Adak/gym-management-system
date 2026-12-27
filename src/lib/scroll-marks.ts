export type Mark = { label: string; top: number; bottom: number }

/** A list this many screens tall is long enough to need the marker. */
const LONG = 1.5
/** A line this close under a row still belongs to it: the gap between two rows, or a heading between two groups. */
const GAP = 64

export const isLong = (marks: Mark[], screen: number) =>
  marks.length > 1 && Math.max(...marks.map((m) => m.bottom)) - Math.min(...marks.map((m) => m.top)) > screen * LONG

/** The label of the row at a height on the screen; null above or below the list, and where two columns there disagree. */
export function labelAt(marks: Mark[], y: number): string | null {
  const here = marks.filter((m) => m.top <= y && m.bottom >= y)
  if (here.length) return here.every((m) => m.label === here[0].label) ? here[0].label : null
  const above = marks.filter((m) => m.bottom < y && y - m.bottom < GAP).sort((a, b) => b.bottom - a.bottom)[0]
  return above?.label ?? null
}
