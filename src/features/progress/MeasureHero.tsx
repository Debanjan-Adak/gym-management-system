import { ChartLineUp } from '@phosphor-icons/react'
import { Block } from '@/components/kit/Block'
import { SplitBar } from '@/components/kit/SplitBar'
import { goalProgress, signed } from './goal'

/** The one big measurement: latest figure and one short line. With a goal weight, a bar shows the real share of the way
 *  walked. `points` must not be empty. */
export function MeasureHero({ label, unit, points, goal }: {
  label: string; unit: string; points: { date: string; value: number }[]; goal?: number | null
}) {
  const first = points[0]
  const last = points[points.length - 1]
  const progress = goal ? goalProgress(first.value, last.value, goal) : null
  return (
    <Block tone="orange" size="wide" icon={ChartLineUp} label={label} figure={String(last.value)} unit={unit}
      note={progress ? progress.text : points.length < 2 ? 'First reading' : `${signed(last.value - first.value, unit)} so far`}
      visual={progress ? <SplitBar label={`${label} goal`} legend={false} total={100} segments={[{ label: 'Done', value: Math.round(progress.fill * 100), text: `${Math.round(progress.fill * 100)}%, ${progress.text}` }]} /> : undefined} />
  )
}
