import { Fire } from '@phosphor-icons/react'
import { FILLED, StatTile } from '@/components/shared/StatTile'
import { useUserId } from '../member/api'
import { add, nutrientsOf, useDayLog, useMyTarget, ZERO } from './nutrition-api'

const istToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())

/** Home widget: calories eaten today against the member's daily target. Opens Nutrition. */
export function NutritionCard() {
  const userId = useUserId()
  const log = useDayLog(istToday())
  const t = useMyTarget(userId)
  const kcal = (log.data ?? []).reduce((s, r) => (r.foods ? add(s, nutrientsOf(r.foods, Number(r.grams))) : s), ZERO).kcal
  const target = t.data?.target?.kcal
  return (
    <StatTile
      to="/member/nutrition"
      label="Calories today"
      value={String(Math.round(kcal))}
      loading={log.isPending}
      aside={<Fire size={20} aria-hidden="true" />}
      className={`tile-hero ${FILLED} bg-[var(--ref-yellow)]! text-[var(--occ-fg)]`}
      note={target ? `of ${target.toLocaleString('en-IN')} kcal` : 'Set your target in Nutrition'}
    />
  )
}
