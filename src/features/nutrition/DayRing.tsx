import type { Nutrients } from './nutrition-api'
import { MACROS, ringArcs } from './ring'

const GAP = 2

/** A day's calories by protein, carbs and fat, in the calorie bar's colours and by its rule (4, 4 and 9 kcal a gram).
 *  Nothing when there is nothing to split. */
export function DayRing({ eaten }: { eaten: Nutrients }) {
  const arcs = ringArcs(MACROS.map((m) => eaten[m.key] * m.perGram))
  if (!arcs.length) return null
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" strokeWidth="3.5"
      className="absolute inset-0 size-full -rotate-90 transition-opacity duration-200 motion-reduce:transition-none starting:opacity-0">
      {arcs.map((a) => {
        const drawn = arcs.length > 1 ? a.length - GAP : a.length
        return (
          <circle key={MACROS[a.i].key} cx="20" cy="20" r="18.25" pathLength="100" stroke="var(--kit-bg)" className={`kit-tone-${MACROS[a.i].tone}`}
            strokeDasharray={`${drawn} ${100 - drawn}`} strokeDashoffset={-(a.start + (a.length - drawn) / 2)} />
        )
      })}
    </svg>
  )
}
