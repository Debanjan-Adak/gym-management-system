import { Block } from '@/components/kit/Block'
import { PillBars } from '@/components/kit/PillBars'
import { shortDay } from './progress-api'

const SHOWN = 8

/** The last few readings of one measurement as bars. Bars start below the lowest reading so a change can be seen;
 *  the line under them gives the true range. */
export function MeasureBars({ label, unit, points }: { label: string; unit: string; points: { date: string; value: number }[] }) {
  const last = points.slice(-SHOWN)
  const values = last.map((p) => p.value)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const floor = low - Math.max(1, high - low)
  return (
    <Block size="wide" label={label} note={`${low} to ${high} ${unit}`}
      visual={<PillBars caption={`${label} by reading`} format={(v) => `${Math.round((v + floor) * 10) / 10} ${unit}`}
        data={last.map((p) => ({ label: shortDay(p.date), value: p.value - floor }))} />} />
  )
}
