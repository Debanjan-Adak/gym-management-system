import { todayIST } from './dates'
import { weekOf } from './attendance-stats'

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** This week, Monday first, as round day marks: filled when the member came in. `small` drops the day letters. */
export function WeekRings({ days, small }: { days: Set<string>; small?: boolean }) {
  const today = todayIST()
  const week = weekOf(today)
  const came = week.filter((d) => days.has(d)).length
  return (
    <span role="img" aria-label={`Came in on ${came} of 7 days this week`} className={`flex ${small ? 'gap-2' : 'justify-between'}`}>
      {week.map((d, i) => small ? (
        <span key={d} className={`size-3 rounded-full border-2 border-current ${days.has(d) ? 'bg-current' : ''}`} />
      ) : (
        <span key={d} className={`grid size-10 place-items-center rounded-full border-[3px] text-sm font-bold ${days.has(d) ? 'border-[var(--visit)] text-foreground' : 'border-border text-muted-foreground'} ${d === today ? 'bg-secondary' : ''}`}>
          {LETTERS[i]}
        </span>
      ))}
    </span>
  )
}
