import { CaretRight, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Sheet } from '@/components/shared/Sheet'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { btn } from '@/components/shared/styles'
import { Spark } from '@/components/shared/TileCharts'
import { useHealthProfile } from '../health/health-api'
import { MeasureHero } from '../progress/MeasureHero'
import { MeasurementForm } from '../progress/MeasurementForm'
import { useMeasurements } from '../progress/progress-api'

/** Nutrition's Progress tab: current weight against the goal weight, its change and a small line. */
export function WeightTab({ userId }: { userId: string }) {
  const measurements = useMeasurements(userId)
  const health = useHealthProfile(userId)
  const [adding, setAdding] = useState(false)

  if (measurements.isPending || health.isPending) return <SkeletonCard className="h-48 rounded-[var(--radius-lg)]" />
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
    <div className="flex flex-col gap-4">
      {points.length > 0 ? (
        <MeasureHero label="Weight" unit="kg" points={points} goal={goal}>
          <Spark values={points.map((p) => p.value)} className="mt-4 h-16 w-full" />
        </MeasureHero>
      ) : (
        <div className="flex flex-col items-start gap-2">
          <p className="text-base font-semibold">No weight logged yet.{goal ? ` Your goal is ${goal} kg.` : ''}</p>
          <button type="button" onClick={() => setAdding(true)} className={btn('primary', 'md')}><Plus weight="bold" aria-hidden="true" />Add weight</button>
        </div>
      )}
      {!goal && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-base font-semibold">No goal weight yet.</p>
          <Link to="/member/profile" className={btn('secondary', 'md')}>Add goal weight</Link>
        </div>
      )}
      {points.length > 0 && (
        <Link to="/member/progress" className="flex min-h-11 items-center justify-between gap-2 text-base font-semibold">
          Full progress<CaretRight size={18} aria-hidden="true" />
        </Link>
      )}
      <Sheet open={adding} onClose={() => setAdding(false)} title="Add measurements">
        <MeasurementForm memberId={userId} self rows={measurements.data} onDone={() => setAdding(false)} />
      </Sheet>
    </div>
  )
}
