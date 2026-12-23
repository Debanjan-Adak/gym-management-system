import { ForkKnife, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Digits } from '@/components/shared/Figure'
import { NoValue } from '@/components/shared/NoValue'
import { btn } from '@/components/shared/styles'
import { AddFoodSheet } from '../nutrition/AddFoodSheet'
import { add, nutrientsOf, useDayLog, useMyTarget, ZERO } from '../nutrition/nutrition-api'
import { useUserId } from './api'
import { todayIST } from './dates'

/** Food today on Home: calories so far, and a button that logs food without leaving the page. The rest opens Nutrition. */
export function FoodCard() {
  const today = todayIST()
  const log = useDayLog(today)
  const target = useMyTarget(useUserId()).data?.target?.kcal
  const [adding, setAdding] = useState(false)
  const kcal = Math.round((log.data ?? []).reduce((s, r) => (r.foods ? add(s, nutrientsOf(r.foods, Number(r.grams))) : s), ZERO).kcal)
  const n = (v: number) => Math.round(v).toLocaleString('en-IN')
  return (
    <section aria-label="Food today" className="kit-tone-ink kit-card kit-enter relative flex items-center justify-between gap-2 rounded-[var(--radius-lg)] p-4">
      <Link to="/member/nutrition" aria-label="Nutrition" className="kit-cover" />
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-lg font-black leading-6"><ForkKnife size={28} weight="fill" className="shrink-0" aria-hidden="true" />Food today</p>
        <p className="mt-2 whitespace-nowrap text-base text-muted-foreground">
          <b className="text-2xl font-black text-foreground">{log.isSuccess ? <Digits text={n(kcal)} /> : <NoValue />}</b> {target ? `of ${n(target)} kcal` : 'kcal'}
        </p>
        {log.isError && <p role="alert" className="text-base">Couldn’t load</p>}
      </div>
      <button type="button" onClick={() => setAdding(true)} aria-haspopup="dialog" aria-label="Add food" className={btn('primary', 'lg', 'relative z-10 shrink-0 max-[430px]:size-12 max-[430px]:!px-0')}><Plus size={24} weight="bold" aria-hidden="true" /><span className="max-[430px]:hidden">Add food</span></button>
      <AddFoodSheet open={adding} onClose={() => setAdding(false)} day={today} />
    </section>
  )
}
