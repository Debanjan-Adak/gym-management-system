import { DateInput } from '@/components/shared/DateInput'
import { FilterTabs } from '@/components/shared/FilterTabs'
import type { usePeriod } from './period'

const dateInput = 'h-12 w-full rounded-xl border border-[var(--border-strong)] bg-background px-3 text-base hover:bg-foreground/5'

/** Weekly / Monthly / Custom on one line with what they mean: the range in short words, or for Custom the two dates
 *  right beside the tabs (under them on a phone). */
export function PeriodPicker({ period }: { period: ReturnType<typeof usePeriod> }) {
  const { kind, range, label, setKind, setCustom } = period
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <FilterTabs
        label="Period"
        value={kind}
        onChange={setKind}
        tabs={[
          { id: 'week', label: 'Weekly' },
          { id: 'month', label: 'Monthly' },
          { id: 'custom', label: 'Custom' },
        ]}
      />
      {kind === 'custom' ? (
        <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:w-auto sm:grid-cols-[11rem_auto_11rem]">
          <DateInput aria-label="From" className={dateInput} value={range.from} max={range.to} onChange={(e) => e.target.value && setCustom({ from: e.target.value })} />
          <span aria-hidden="true" className="text-muted-foreground">–</span>
          <DateInput aria-label="To" className={dateInput} value={range.to} min={range.from} onChange={(e) => e.target.value && setCustom({ to: e.target.value })} />
        </div>
      ) : (
        <p className="pl-1 text-sm font-medium tabular-nums text-muted-foreground" aria-live="polite">{label}</p>
      )}
    </div>
  )
}
