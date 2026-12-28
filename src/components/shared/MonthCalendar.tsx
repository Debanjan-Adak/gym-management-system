const WEEKDAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** How one day looks and reads. Leave it out for a day there is nothing to say about. */
export type DayLook = {
  /** Fill, ring and text colour of the day's circle. */
  className: string
  /** Read out after the date: "on time", "2 visits". */
  label: string
  /** A small count on the circle's corner. */
  badge?: string
}

const words = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

/** One month of round days, Monday first. The number sits inside the circle and the circle's fill says how the day went, so a
 *  phone shows the whole month and the chosen day under it at once. The member's visits and a staff member's days both use it. */
export function MonthCalendar({ month, today, chosen, onPick, look, canPick }: {
  /** Any date in the month, yyyy-mm-dd. */
  month: string
  today: string
  chosen?: string
  onPick: (date: string) => void
  look: (date: string) => DayLook | undefined
  canPick: (date: string) => boolean
}) {
  const ym = month.slice(0, 7)
  const lead = (new Date(`${ym}-01T00:00:00Z`).getUTCDay() + 6) % 7
  const total = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0)).getUTCDate()
  return (
    <div className="-mx-2 sm:mx-0">
      <div className="grid grid-cols-7 pb-1 text-center text-base font-semibold text-muted-foreground" aria-hidden="true">
        {WEEKDAY_LETTERS.map((w, i) => <span key={i}>{w}</span>)}
      </div>
      {/* Always six weeks tall, so changing month never moves what is under it. */}
      <div className="grid min-h-72 auto-rows-[3rem] grid-cols-7">
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length: total }, (_, i) => {
          const date = `${ym}-${String(i + 1).padStart(2, '0')}`
          const day = look(date)
          return (
            <button
              key={date}
              type="button"
              data-day
              disabled={!canPick(date)}
              aria-pressed={date === chosen}
              aria-current={date === today ? 'date' : undefined}
              aria-label={`${words(date)}${day ? `, ${day.label}` : ''}`}
              onClick={() => onPick(date)}
              className="group grid min-w-0 place-items-center"
            >
              <span className={`relative grid size-9 place-items-center rounded-full text-base font-bold tabular-nums sm:size-10 ${date === chosen ? 'outline-2 outline-offset-2 outline-foreground' : ''} ${day?.className ?? 'text-[var(--text-muted)] group-enabled:group-hover:bg-foreground/10'} ${date === today && !day ? '!text-accent' : ''}`}>
                {i + 1}
                {day?.badge && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-foreground px-1 text-xs font-bold text-background">{day.badge}</span>}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
