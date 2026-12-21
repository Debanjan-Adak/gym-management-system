import { useState } from 'react'
import { Plus, Tray } from '@phosphor-icons/react'
import { FilterTabs } from '@/components/shared/FilterTabs'
import { Sheet } from '@/components/shared/Sheet'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { MeasurementChart } from './MeasurementChart'
import { MeasurementForm } from './MeasurementForm'
import { PARAMS, shortDay, useMeasurements, type Measurement, type ParamKey } from './progress-api'
import { btn } from '@/components/shared/styles'

const signed = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n * 10) / 10)} ${unit}`

function series(rows: Measurement[]) {
  return PARAMS.map((p) => {
    const points = rows.flatMap((r) => (r[p.key] == null ? [] : [{ date: r.measured_on, value: Number(r[p.key]) }]))
    const first = points[0]
    const last = points[points.length - 1]
    return { ...p, points, first, last, change: points.length >= 2 ? last.value - first.value : null }
  })
}

/** A member's progress: the one number that matters (the picked measurement, weight first) and its change since the start,
 *  then its chart. Adding and the full history sit one tap away. */
function Body({ memberId, canAdd, self, rows }: { memberId: string; canAdd: boolean; self: boolean; rows: Measurement[] }) {
  const [pick, setPick] = useState<ParamKey>('weight_kg')
  const [adding, setAdding] = useState(false)
  const have = series(rows).filter((s) => s.points.length > 0)
  const s = have.find((h) => h.key === pick) ?? have[0]

  const addButton = canAdd && (
    <button type="button" onClick={() => setAdding(true)} className={btn('primary', 'md')}>
      <Plus weight="bold" aria-hidden="true" />Add
    </button>
  )

  return (
    <div className="flex flex-col gap-4 lg:max-w-3xl">
      {s ? (
        <>
          <section className="flex min-h-48 flex-col justify-between gap-2 rounded-[var(--radius-lg)] bg-[var(--tile-lime)] p-4 text-[var(--tile-lime-fg)]">
            <h2 className="text-base font-extrabold">{s.label}</h2>
            <div>
              <p className="dot-num text-7xl">{s.last.value}<span className="unit">{s.unit}</span></p>
              <p className="mt-2 text-base font-semibold">
                {s.change == null ? `First reading, ${shortDay(s.first.date)}` : `${signed(s.change, s.unit)} since ${shortDay(s.first.date)}`}
              </p>
            </div>
          </section>
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              {have.length > 1 && (
                <FilterTabs label="Measurement" value={s.key} onChange={setPick} tabs={have.map((h) => ({ id: h.key, label: h.label }))} />
              )}
            </div>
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
  if (query.isPending) return <SkeletonCard className="h-64 rounded-[var(--radius-lg)]" />
  if (query.isError) {
    return (
      <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
        <p className="font-semibold">Couldn't load this</p>
        <button onClick={() => query.refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
      </div>
    )
  }
  return <Body memberId={memberId} canAdd={canAdd} self={self} rows={query.data} />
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
