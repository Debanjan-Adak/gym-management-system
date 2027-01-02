import { Money, Receipt, TrendUp, Wrench } from '@phosphor-icons/react'
import { useState } from 'react'
import { Block, PageHead } from '@/components/kit'
import { Trend } from '@/components/shared/Trend'
import { formatINR } from '@/lib/format'
import { ExpensePie } from './ExpensePie'
import { expenseSlices, inSlice, nameOf, previousRange, SALARY, spentOn } from './expense-slices'
import { useExpenseList, type ExpenseRow } from './finance-api'
import { ExpensesList } from './finance/ExpensesList'
import { usePeriod } from './finance/period'
import { PeriodDates, PeriodMenu } from './finance/PeriodPicker'
import { todayIst } from './ist'

/** A small tile sizes its figure by its own characters; in a narrow tile this cap is low enough that the amounts match. */
const SAME_SIZE = 'max-xl:[--fig-cap:2.25rem]'

const sum = (rows: ExpenseRow[]) => rows.reduce((t, e) => t + e.amount, 0)

/** The change against the period before. Spending more is the bad way round. Nothing to say when nothing was spent then. */
function change(now: number, before: number) {
  if (before <= 0) return undefined
  const pct = Math.round(((now - before) / before) * 100)
  return <Trend lowIsGood direction={pct > 0 ? 'up' : pct < 0 ? 'down' : 'level'} value={`${Math.abs(pct)}%`}
    label={pct === 0 ? 'Level with the period before' : `${pct > 0 ? 'Up' : 'Down'} ${Math.abs(pct)}% on the period before`} />
}

/** What the gym spent in the chosen period: four figures, what it went on, then every expense. */
export default function ExpensesPage() {
  const period = usePeriod()
  // The same rows make the figures, the pie and the list, so they can't disagree.
  const { data, isPending } = useExpenseList(period.range)
  const before = previousRange(period.range, todayIst())
  const earlier = useExpenseList(before ?? period.range, !!before)
  const rows = data ?? []
  const slices = expenseSlices(rows)
  const [picked, setPicked] = useState<string | null>(null)
  const slice = slices.find((s) => s.label === picked)
  // Salaries or Equipment can be picked from its tile even when the pie has folded it into "Everything else".
  const only = slice ? (e: ExpenseRow) => inSlice(e, slice) : picked && rows.some((e) => nameOf(e) === picked) ? (e: ExpenseRow) => nameOf(e) === picked : undefined

  // The usual month has spending, so the pie's place is held while it loads.
  const withPie = isPending || slices.length > 0
  const total = data ? formatINR(sum(data)) : '–'
  const biggest = slices[0]
  const salaries = spentOn(rows, SALARY)
  const equipment = spentOn(rows, 'Equipment')
  const money = (v: number) => (data ? formatINR(v) : '–')
  const pick = (n: string) => setPicked(picked === n ? null : n)
  const tile = (n: string) => ({ onOpen: rows.some((e) => nameOf(e) === n) ? () => pick(n) : undefined, className: `${SAME_SIZE} ${picked === n ? 'ring-2 ring-inset ring-[var(--occ-fg)]' : ''}` })

  return (
    <>
      <PageHead title="Expenses" avatar={<PeriodMenu period={period} />} />
      <PeriodDates period={period} />
      <div className={`mb-6 grid gap-[var(--tile-gap)] ${withPie ? 'lg:grid-cols-2' : ''}`}>
        <div className={`grid auto-rows-fr grid-cols-2 gap-[var(--tile-gap)] ${withPie ? '' : 'lg:grid-cols-4'}`}>
          <Block className={SAME_SIZE} tone="pink" icon={Receipt} label="Total spent" figure={total} loading={isPending} note={data && earlier.data ? (before ? change(sum(data), sum(earlier.data)) : undefined) : '\u00a0'} />
          <Block tone="yellow" icon={TrendUp} label="Biggest cost" loading={isPending} {...(biggest ? tile(biggest.label) : {})}
            // A name is not a figure: body font, two lines at most, so a long category never spills out of its tile.
            visual={<><p className="line-clamp-2 break-words text-2xl font-black leading-7">{biggest?.label ?? '–'}</p>{biggest && <p className="money mt-2 text-base leading-6">{formatINR(biggest.value)}</p>}</>} />
          <Block tone="lilac" icon={Money} label="Salaries" figure={money(salaries.value)} loading={isPending} note={data ? `${salaries.share}% of total` : '\u00a0'} {...tile(SALARY)} />
          <Block tone="blue" icon={Wrench} label="Equipment" figure={money(equipment.value)} loading={isPending} note={data ? `${equipment.share}% of total` : '\u00a0'} {...tile('Equipment')} />
        </div>
        {isPending && <div aria-hidden="true" className="skeleton min-h-64 rounded-[var(--radius-lg)] lg:min-h-0" />}
        {slices.length > 0 && <ExpensePie slices={slices} picked={slice?.label ?? null} onPick={setPicked} />}
      </div>
      <ExpensesList range={period.range} label={period.label} only={only} title={only ? picked! : undefined} />
    </>
  )
}
