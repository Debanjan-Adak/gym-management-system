import { addDays, DAY_LETTERS, DAY_NAMES, mondayOf } from '@/features/owner/ist'

const monthFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const label = (d: string) => monthFmt.format(new Date(`${d}T00:00:00Z`))

/** Two weeks, Monday to Sunday, always open on the page. Tap days to pick many. Past and closed days cannot be picked. */
export function DayPicker({ today, selected, onChange, closures }: {
  today: string; selected: Set<string>; onChange: (next: Set<string>) => void; closures: Map<string, string | null>
}) {
  const start = mondayOf(today)
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i))
  const open = (d: string) => d >= today && !closures.has(d)
  const toggle = (d: string) => {
    const next = new Set(selected)
    if (next.has(d)) next.delete(d)
    else next.add(d)
    onChange(next)
  }
  const pick = (list: string[]) => onChange(new Set(list.filter(open)))
  const closedHere = days.filter((d) => closures.has(d))
  const chip = 'h-10 rounded-full border px-4 text-sm font-semibold hover:bg-foreground/10'

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={chip} onClick={() => pick(days.slice(0, 6))}>Mon–Sat this week</button>
        <button type="button" className={chip} onClick={() => pick(days)}>Every day</button>
        {selected.size > 0 && <button type="button" className={chip} onClick={() => onChange(new Set())}>Clear</button>}
      </div>
      <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Days">
        {DAY_LETTERS.map((l, i) => (
          <span key={i} aria-hidden="true" className="text-center text-xs font-bold text-[var(--text-faint)]">{l}</span>
        ))}
        {days.map((d, i) => {
          const isOn = selected.has(d)
          const closed = closures.has(d)
          const past = d < today
          return (
            <button
              key={d}
              type="button"
              disabled={!open(d)}
              aria-pressed={isOn}
              aria-label={`${DAY_NAMES[i % 7]} ${label(d)}${closed ? ', gym closed' : past ? ', past' : ''}`}
              onClick={() => toggle(d)}
              className={`flex aspect-square min-h-11 flex-col items-center justify-center rounded-[var(--radius-md)] border text-base font-bold transition-colors duration-[var(--dur)] ${
                isOn ? 'border-accent bg-accent text-accent-foreground' : 'bg-background hover:bg-foreground/10'
              } ${closed ? 'line-through' : ''} disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <span className="text-lg font-bold leading-none tabular-nums">{Number(d.slice(8))}</span>
              {d === today && <span className="mt-0.5 text-[10px] font-semibold leading-none no-underline">Today</span>}
            </button>
          )
        })}
      </div>
      {closedHere.length > 0 && (
        <ul className="text-sm text-muted-foreground">
          {closedHere.map((d) => (
            <li key={d}><span className="line-through">{label(d)}</span> Gym closed{closures.get(d) ? `: ${closures.get(d)}` : ''}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
