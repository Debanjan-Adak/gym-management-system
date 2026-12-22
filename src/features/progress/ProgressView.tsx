import { useState } from 'react'
import { Plus, Tray } from '@phosphor-icons/react'
import { Sheet } from '@/components/shared/Sheet'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { useHealthProfile } from '@/features/health/health-api'
import { signed } from './goal'
import { MeasureHero } from './MeasureHero'
import { MeasurementChart } from './MeasurementChart'
import { MeasurementForm } from './MeasurementForm'
import { PARAMS, shortDay, useMeasurements, type Measurement, type ParamKey } from './progress-api'
import { btn } from '@/components/shared/styles'

function series(rows: Measurement[]) {
  return PARAMS.map((p) => {
    const points = rows.flatMap((r) => (r[p.key] == null ? [] : [{ date: r.measured_on, value: Number(r[p.key]) }]))
    const first = points[0]
    const last = points[points.length - 1]
    return { ...p, points, first, last, change: points.length >= 2 ? last.value - first.value : null }
  })
}

/** A member's progress: weight first (filling towards the goal weight when there is one), a plain tile for each other
 *  measurement, then the chart of the tapped one. Adding and the full history sit one tap away. */
function Body({ memberId, canAdd, self, rows, goal }: { memberId: string; canAdd: boolean; self: boolean; rows: Measurement[]; goal: number | null }) {
  const [pick, setPick] = useState<ParamKey>('weight_kg')
  const [adding, setAdding] = useState(false)
  const have = series(rows).filter((s) => s.points.length > 0)
  const hero = have[0]
  const others = have.slice(1)
  const s = have.find((h) => h.key === pick) ?? hero

  const addButton = canAdd && (
    <button type="button" onClick={() => setAdding(true)} className={btn('primary', 'md')}>
      <Plus weight="bold" aria-hidden="true" />Add
    </button>
  )

  return (
    <div className="flex flex-col gap-4 lg:max-w-3xl">
      {s ? (
        <>
          <MeasureHero label={hero.label} unit={hero.unit} points={hero.points} goal={hero.key === 'weight_kg' ? goal : null}
            selected={others.length > 0 && s.key === hero.key} onSelect={others.length > 0 ? () => setPick(hero.key) : undefined} />
          {others.length > 0 && (
            <ul className="grid grid-cols-2 gap-2">
              {others.map((o) => (
                <li key={o.key} className="flex">
                  <button type="button" aria-pressed={s.key === o.key} onClick={() => setPick(o.key)}
                    className={`flex w-full flex-col gap-2 rounded-[var(--radius-lg)] border-2 bg-card p-4 text-left ${s.key === o.key ? 'border-foreground' : 'border-border'}`}>
                    <span className="text-base font-extrabold">{o.label}</span>
                    <span className="dot-num text-4xl">{o.last.value}<span className="unit">{o.unit}</span></span>
                    <span className="text-base text-muted-foreground">{o.change == null ? `First reading, ${shortDay(o.first.date)}` : `${signed(o.change, o.unit)} since ${shortDay(o.first.date)}`}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex min-h-11 items-center justify-between gap-2">
            {others.length > 0 ? <h2 className="text-lg font-extrabold">{s.label}</h2> : <span />}
            {addButton}
          </div>
          {s.points.length >= 2 && <MeasurementChart points={s.points} unit={s.unit} label={s.label} />}
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-base text-muted-foreground">All readings</summary>
            <ul className="max-h-72 divide-y divide-dashed divide-border overflow-y-auto">
              {[...s.points].reverse().map((p, i) => (
                <li key={i} className="flex justify-between py-2 text-base"><span>{shortDay(p.date)}</span><span className="tabular-nums">{p.value} {s.unit}</span></li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <div className="flex flex-col items-start gap-2 rounded-[var(--radius-lg)] border border-dashed p-6">
          <Tray size={28} className="text-muted-foreground" aria-hidden="true" />
          <p className="text-base font-semibold">No measurements yet</p>
          {canAdd ? addButton : <p className="text-base text-muted-foreground">Your trainer adds them.</p>}
        </div>
      )}
      {canAdd && (
        <Sheet open={adding} onClose={() => setAdding(false)} title="Add measurements">
          <MeasurementForm memberId={memberId} self={self} rows={rows} onDone={() => setAdding(false)} />
        </Sheet>
      )}
    </div>
  )
}

export function ProgressView({ memberId, canAdd, self }: { memberId: string; canAdd: boolean; self: boolean }) {
  const query = useMeasurements(memberId)
  // The goal weight lives on the health profile. Without it (none, or not readable) the hero is a plain tile.
  const health = useHealthProfile(memberId)
  if (query.isPending || health.isLoading) return <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" />
  if (query.isError) {
    return (
      <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
        <p className="font-semibold">Couldn't load this</p>
        <button onClick={() => query.refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
      </div>
    )
  }
  return <Body memberId={memberId} canAdd={canAdd} self={self} rows={query.data} goal={health.data?.target_weight_kg ? Number(health.data.target_weight_kg) : null} />
}

export default function MemberProgressPage() {
  const uid = useAuth().session?.user.id
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">My progress</h1>
      {uid && <ProgressView memberId={uid} canAdd self />}
    </>
  )
}
