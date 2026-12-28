import { isMoney } from '@/lib/format'
import { percents, piePaths, threeShares } from './geometry'
import { usePick } from './usePick'

/** Far apart from each other, in yoga mode too, where orange turns lavender. */
const TONES = ['orange', 'blue', 'yellow']

/**
 * Shares of a whole as a pie, biggest first from the top, each slice in its own tile colour. Beside it the name and percent
 * of each; amounts show on a PC only. Three entries at most (see threeShares).
 *
 * @example
 * <PieSplit label="Collected by method" format={formatINR} slices={[{ label: 'Cash', value: 4000 }]} />
 */
export function PieSplit({ label, slices, format, stackOnXl }: { label: string; slices: { label: string; value: number }[]; format: (value: number) => string; /** For a card a third of a wide PC: the list goes under the pie. */ stackOnXl?: boolean }) {
  const pick = usePick()
  const all = slices.filter((s) => s.value > 0).sort((a, b) => b.value - a.value)
  const allShare = percents(all.map((s) => s.value))
  const shown = threeShares(all)
  const values = shown.map((s) => s.value)
  const share = percents(values)
  const dim = (i: number) => (pick.over !== null && pick.over !== i ? 'kit-dim' : '')
  if (!shown.length) return null
  return (
    <div role="img" aria-label={`${label}: ${all.map((s, i) => `${s.label} ${allShare[i]}%, ${format(s.value)}`).join('; ')}`} {...pick.chart}
      className={`relative flex min-w-0 items-center gap-4 lg:gap-8 ${stackOnXl ? 'xl:flex-col xl:gap-4' : ''}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true" className="kit-pie size-36 shrink-0 lg:size-44">
        {piePaths(values).map((d, i) => (
          <path key={shown[i].label} d={d} {...pick.column(i)} className={`kit-tone-${TONES[i]} kit-slice ${dim(i)}`} />
        ))}
      </svg>
      <ul aria-hidden="true" className={`flex min-w-0 flex-1 flex-col gap-3 text-base leading-5 ${stackOnXl ? 'xl:w-full' : 'lg:max-w-sm'}`}>
        {shown.map((s, i) => (
          <li key={s.label} {...pick.column(i)} className={`flex items-center gap-2 ${dim(i)}`}>
            <span className={`kit-tone-${TONES[i]} size-4 shrink-0 rounded-full bg-[var(--kit-bg)]`} />
            <span className="min-w-0 flex-1 break-words">{s.label}</span>
            <span className="font-bold tabular-nums">{share[i]}%</span>
            <span className={`w-28 text-right tabular-nums max-lg:hidden ${isMoney(format(s.value)) ? 'money' : ''}`}>{format(s.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
