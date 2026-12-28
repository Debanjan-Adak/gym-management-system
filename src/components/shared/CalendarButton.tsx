import { CalendarBlank } from '@phosphor-icons/react'
import { toTop } from '@/lib/motion'
import { DateInput } from './DateInput'
import { HEAD_ROUND } from './styles'

/** The round calendar button of a page's title row, on a page where one date decides what the whole page shows. */
export function CalendarButton({ label, value, min, max, onPick }: { label: string; value: string; min?: string; max?: string; onPick: (date: string) => void }) {
  return (
    <DateInput aria-label={label} value={value} min={min} max={max} className={HEAD_ROUND}
      icon={<CalendarBlank size={24} weight="fill" aria-hidden="true" />}
      onChange={(e) => { if (!e.target.value) return; onPick(e.target.value); toTop() }} />
  )
}
