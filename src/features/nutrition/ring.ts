/** The three macros, their colours and calories a gram, in the calorie bar and the day rings. */
export const MACROS = [
  { key: 'protein_g', name: 'Protein', tone: 'lilac', perGram: 4 },
  { key: 'carbs_g', name: 'Carbs', tone: 'pink', perGram: 4 },
  { key: 'fat_g', name: 'Fat', tone: 'yellow', perGram: 9 },
] as const

/** A day's ring as arcs out of 100, in the order given. A part with nothing is left out and one alone fills the ring. A very
 *  small part is held at `least` so it can still be seen, and the others give up the room. */
export function ringArcs(parts: number[], least = 6) {
  const sum = parts.reduce((t, v) => t + v, 0)
  const on = parts.flatMap((v, i) => (v > 0 ? [{ i, share: (v / sum) * 100 }] : []))
  if (on.length < 2) return on.map(({ i }) => ({ i, start: 0, length: 100 }))
  const small = on.filter((p) => p.share < least)
  const room = 100 - small.length * least
  const big = 100 - small.reduce((t, p) => t + p.share, 0)
  let start = 0
  return on.map(({ i, share }) => {
    const length = share < least ? least : (share * room) / big
    const arc = { i, start, length }
    start += length
    return arc
  })
}
