import { CurrencyInr, Receipt, Wrench } from '@phosphor-icons/react'
import { Block, PageHead } from '@/components/kit'
import { formatINR } from '@/lib/format'
import { useFinanceSummary } from './finance-api'
import { ExpensesList } from './finance/ExpensesList'
import { usePeriod } from './finance/period'
import { PeriodDates, PeriodMenu } from './finance/PeriodPicker'

/** What the gym spent in the chosen period: the total, what went on equipment, the rest, then every expense. */
export default function ExpensesPage() {
  const period = usePeriod()
  const { data, isPending, isLoadingError: isError, refetch } = useFinanceSummary(period.range)
  const v = (n: number | undefined) => (n === undefined ? '–' : formatINR(n))
  const total = v(data && data.equipment + data.other)
  return (
    <>
      <PageHead title="Expenses" avatar={<PeriodMenu period={period} />} />
      <PeriodDates period={period} />
      {isError && <p role="alert" className="mb-2 text-base">Couldn’t load totals. <button onClick={() => refetch()} className="min-h-11 underline">Try again</button></p>}
      <div className="mb-6 grid grid-cols-2 gap-[var(--tile-gap)] lg:grid-cols-3">
        <Block tone="orange" icon={CurrencyInr} label="Spent" figure={total} fit={total} loading={isPending} className="kit-span max-lg:col-span-2" />
        <Block tone="pink" icon={Wrench} label="Equipment" figure={v(data?.equipment)} fit={total} loading={isPending} />
        <Block tone="lilac" icon={Receipt} label="Other" figure={v(data?.other)} fit={total} loading={isPending} />
      </div>
      <ExpensesList range={period.range} label={period.label} />
    </>
  )
}
