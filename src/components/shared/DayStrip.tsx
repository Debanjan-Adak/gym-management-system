import { dayName, fmtDay as fmt, stripDays } from './day-strip'
import { btn } from './styles'

/** Seven round days (see stripDays); an older day is named over them, with a way back to today. No arrows: an older day comes from the calendar button in
 *  the page's title row. */
export function DayStrip({ day, today, onPick, min }: { day: string; today: string; onPick: (d: string) => void; min?: string }) {
  const days = stripDays(day, today, min)
  return (
    <div className="flex min-w-0 flex-col gap-2 lg:max-w-xl">
      {!days.includes(today) && (
        <div className="flex min-h-11 items-center gap-2">
          <h2 aria-live="polite" className="min-w-0 flex-1 truncate text-lg font-extrabold">{dayName(day, today)}</h2>
          <button type="button" onClick={() => onPick(today)} className={btn('secondary', 'sm')}>Today</button>
        </div>
      )}
      {/* The whole column is the target; on the narrowest phones the row reaches into the margin to keep it 44px wide. */}
      <div role="group" aria-label="Pick a day" className="grid grid-cols-7 max-[359px]:-mx-3">
        {days.map((d) => {
          const on = d === day
          return (
            <button key={d} type="button" data-day aria-pressed={on} aria-current={d === today ? 'date' : undefined}
              aria-label={fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => onPick(d)}
              className="flex min-w-0 flex-col items-center gap-1 rounded-full text-base leading-5">
              <span aria-hidden="true" className="text-muted-foreground">{fmt(d, { weekday: 'narrow' })}</span>
              <span aria-hidden="true" className={`grid aspect-square w-[calc(100%-4px)] max-w-11 place-items-center rounded-full font-bold tabular-nums ${on ? 'bg-accent text-accent-foreground' : `border ${d === today ? 'border-2 border-accent' : 'border-[var(--border-strong)]'}`}`}>{Number(d.slice(8))}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
