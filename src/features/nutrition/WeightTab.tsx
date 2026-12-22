import { ChartLineUp, Flag, Plus, Barbell } from '@phosphor-icons/react'
import { useState } from 'react'
import { Block } from '@/components/kit/Block'
import { RowGroup, Row } from '@/components/kit/RowGroup'
import { Sheet } from '@/components/shared/Sheet'
import { btn } from '@/components/shared/styles'
import { useHealthProfile } from '../health/health-api'
import { MeasureBars } from '../progress/MeasureBars'
import { MeasureHero } from '../progress/MeasureHero'
import { MeasurementForm } from '../progress/MeasurementForm'
import { useMeasurements } from '../progress/progress-api'

/** Nutrition's Progress tab: current weight filling towards the goal weight, and its bars. */
export function WeightTab({ userId }: { userId: string }) {
  const measurements = useMeasurements(userId)
  const health = useHealthProfile(userId)
  const [adding, setAdding] = useState(false)

  if (measurements.isPending || health.isPending) return <Block tone="orange" size="hero" label="Body weight" loading />
  if (measurements.isError || health.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-base">Couldn’t load your weight.</p>
        <button type="button" onClick={() => { void measurements.refetch(); void health.refetch() }} className={btn('secondary', 'lg')}>Try again</button>
      </div>
    )
  }

  const points = measurements.data.flatMap((r) => (r.weight_kg == null ? [] : [{ date: r.measured_on, value: Number(r.weight_kg) }]))
  const goal = health.data?.target_weight_kg ? Number(health.data.target_weight_kg) : null

  return (
    <div className="flex flex-col gap-2">
      {points.length > 0 ? (
        <MeasureHero label="Body weight" unit="kg" points={points} goal={goal} />
      ) : (
        <Block tone="orange" size="hero" icon={Barbell} label="Body weight" figure="–" note={goal ? `Goal ${goal} kg` : 'No weight yet'}
          action={{ label: 'Add weight', Icon: Plus, onClick: () => setAdding(true) }} />
      )}
      {points.length >= 2 && <MeasureBars label="Weight readings" unit="kg" points={points} />}
      <RowGroup title="More">
        {!goal && <Row title="Set a goal weight" icon={Flag} to="/member/profile" />}
        <Row title="All measurements" icon={ChartLineUp} to="/member/progress" />
      </RowGroup>
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add measurements">
        <MeasurementForm memberId={userId} self rows={measurements.data} onDone={() => setAdding(false)} />
      </Sheet>
    </div>
  )
}
