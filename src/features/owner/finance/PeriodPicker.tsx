import { DateRangeInput } from '@/components/shared/DateInput'
import { DateNav } from '@/components/shared/DateNav'
import { FilterTabs } from '@/components/shared/FilterTabs'
import type { usePeriod } from './period'

const dateInput = 'h-12 w-full rounded-full border border-[var(--border-strong)] bg-background px-5 text-base hover:bg-foreground/5'

/** Weekly / Monthly / Custom on one line with what they mean: the range in short words, or for Custom the two dates
 *  right beside the tabs (under them on a phone). */
export function PeriodPicker({ period }: { period: ReturnType<typeof usePeriod> }) {
  const { kind, range, label, setKind, setCustom, back, step } = period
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
        <DateRangeInput label="Period" className={`${dateInput} w-full sm:ml-auto sm:w-72`} from={range.from} to={range.to} onChange={(r) => setCustom(r)} />
      ) : (
        <DateNav unit={kind} label={label} onPrev={() => step(1)} onNext={() => step(-1)} canNext={back > 0} />
      )}
    </div>
  )
}
