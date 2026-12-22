import { shortTime } from '@/lib/short'
import { lengthText } from './sessions'

/** Start and end joined by a thin line with two round dots, the length in the middle. `end` replaces the end time's
 *  text (a visit still going on ends "now"). */
export function TimeRail({ from, to, end }: { from: string; to: string; end?: string }) {
  const dot = <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-current" />
  const line = <span aria-hidden="true" className="h-px min-w-3 flex-1 bg-current opacity-40" />
  return (
    <span className="flex items-center gap-2 text-base font-semibold tabular-nums">
      <span className="whitespace-nowrap">{shortTime(from)}</span>
      {dot}{line}
      <span className="whitespace-nowrap"><span className="sr-only">for </span>{lengthText(Math.round((Date.parse(to) - Date.parse(from)) / 60_000))}<span className="sr-only">, until </span></span>
      {line}{dot}
      <span className="whitespace-nowrap">{end ?? shortTime(to)}</span>
    </span>
  )
}
