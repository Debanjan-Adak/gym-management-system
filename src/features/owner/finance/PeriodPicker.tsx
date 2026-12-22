import { CalendarBlank } from '@phosphor-icons/react'
import { DateRangeInput } from '@/components/shared/DateInput'
import { Dropdown } from '@/components/shared/Dropdown'
import type { PeriodKind, usePeriod } from './period'

type Period = ReturnType<typeof usePeriod>

/** One dropdown for the period, on the title line. No arrows, no date; Custom adds the two dates below (PeriodDates). */
export function PeriodMenu({ period }: { period: Period }) {
  const { kind, back, label, setKind, update } = period
  const value = kind === 'custom' ? 'custom' : `${kind}:${back}`
  const options = [
    { value: 'month:0', label: 'This month' },
    { value: 'month:1', label: 'Last month' },
    { value: 'week:0', label: 'This week' },
    { value: 'week:1', label: 'Last week' },
    { value: 'custom', label: 'Custom' },
  ]
  // A link to an older week or month shows its dates.
  if (!options.some((o) => o.value === value)) options.push({ value, label })
  const pick = (v: string) => {
    if (v === 'custom') return setKind('custom')
    const [k, n] = v.split(':') as [PeriodKind, string]
    update({ period: k, back: n === '0' ? null : n, from: null, to: null })
  }
  return (
    <div className="kit-tone-ink kit-card flex min-h-12 shrink-0 items-center rounded-full px-3">
      <Dropdown label="Period" value={value} onChange={pick} options={options} align="right">
        {/* A phone has no room beside the title for the words: a calendar stands in, the list names the choice. */}
        <CalendarBlank size={24} weight="fill" aria-hidden="true" className="lg:hidden" />
        <span className="max-lg:hidden">{options.find((o) => o.value === value)?.label}</span>
      </Dropdown>
    </div>
  )
}

export function PeriodDates({ period }: { period: Period }) {
  if (period.kind !== 'custom') return null
  return <DateRangeInput label="Period" startOpen={period.justCustom} className="kit-tone-ink kit-card mb-4 h-12 w-full rounded-full px-4 text-base sm:w-72" from={period.range.from} to={period.range.to} onChange={period.setCustom} />
}
