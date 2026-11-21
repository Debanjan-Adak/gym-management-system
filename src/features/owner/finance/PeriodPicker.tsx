import { FilterTabs } from '@/components/shared/FilterTabs'
import type { usePeriod } from './period'

const dateInput = 'h-12 w-full rounded-md border border-[var(--border-strong)] bg-background px-3 text-base text-foreground'

/** Weekly / Monthly / Custom, the range in short words, and two date boxes when Custom is chosen. */
export function PeriodPicker({ period }: { period: ReturnType<typeof usePeriod> }) {
  const { kind, range, label, setKind, setCustom } = period
  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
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
        <p className="pl-1 text-sm font-medium tabular-nums text-muted-foreground" aria-live="polite">{label}</p>
      </div>
      {kind === 'custom' && (
        <div className="grid max-w-md grid-cols-2 gap-2">
          <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
            From
            <input type="date" className={dateInput} value={range.from} max={range.to} onChange={(e) => e.target.value && setCustom({ from: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm text-muted-foreground">
            To
            <input type="date" className={dateInput} value={range.to} min={range.from} onChange={(e) => e.target.value && setCustom({ to: e.target.value })} />
          </label>
        </div>
      )}
    </div>
  )
}
