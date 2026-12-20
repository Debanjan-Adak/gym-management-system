import { Tray } from '@phosphor-icons/react'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { useAuth } from '@/features/auth/AuthProvider'
import { MeasurementChart } from './MeasurementChart'
import { MeasurementForm } from './MeasurementForm'
import { PARAMS, shortDay, useMeasurements, type Measurement } from './progress-api'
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

const weeksBetween = (a: string, b: string) => Math.floor((new Date(b).getTime() - new Date(a).getTime()) / (7 * 86_400_000))

function Transformation({ all }: { all: ReturnType<typeof series> }) {
  const moved = all.filter((s) => s.change != null)
  const dates = all.flatMap((s) => s.points.map((p) => p.date)).sort()
  const weeks = dates.length ? weeksBetween(dates[0], dates[dates.length - 1]) : 0
  return (
    <section className="rounded-[var(--radius-lg)] border bg-card p-4">
      <h2 className="text-lg font-extrabold leading-none">Transformation</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {moved.length === 0 ? 'Add a second reading to see your change.' : `Since ${shortDay(dates[0])} · ${weeks} ${weeks === 1 ? 'week' : 'weeks'}`}
      </p>
      {moved.length > 0 && (
        <dl className="mt-3 flex flex-wrap gap-px overflow-hidden rounded-[var(--radius-md)] border bg-border">
          {moved.map((s) => (
            <div key={s.key} className="min-w-[calc(50%-1px)] flex-1 bg-secondary px-3 py-3 sm:min-w-0">
              <dt className="text-xs text-muted-foreground">{s.label}</dt>
              <dd className="mt-1 text-base font-semibold tabular-nums">{signed(s.change!, s.unit)}</dd>
              <dd className="text-xs text-[var(--text-faint)] tabular-nums">{s.first.value} → {s.last.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

/** A member's progress: the summary, the add form (when allowed), then one chart per measurement. */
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
  const rows = query.data
  const all = series(rows)
  return (
    <div className="flex flex-col gap-[var(--tile-gap)] lg:max-w-3xl">
      {rows.length > 0 ? (
        <Transformation all={all} />
      ) : (
        <div className="rounded-[var(--radius-lg)] border border-dashed p-6">
          <Tray size={28} className="mb-2 text-muted-foreground" aria-hidden="true" />
          <p className="font-semibold">No measurements yet</p>
          <p className="mt-1 text-sm text-muted-foreground">{canAdd ? 'Add the first one below.' : 'Your trainer adds them.'}</p>
        </div>
      )}
      {canAdd && <MeasurementForm memberId={memberId} self={self} rows={rows} />}
      {all.filter((s) => s.points.length > 0).map((s) => (
        <section key={s.key} className="rounded-[var(--radius-lg)] border bg-card p-4">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-extrabold leading-none">{s.label}</h2>
            <p className="text-sm font-semibold tabular-nums">{s.last.value} {s.unit}</p>
          </div>
          <p className="mb-2 text-sm text-muted-foreground">{s.change == null ? 'One reading so far' : `${signed(s.change, s.unit)} since start`}</p>
          {s.points.length >= 2 && <MeasurementChart points={s.points} unit={s.unit} label={s.label} />}
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-muted-foreground">See all readings</summary>
            <ul className="mt-2 divide-y divide-dashed divide-border">
              {[...s.points].reverse().map((p, i) => (
                <li key={i} className="flex justify-between py-2"><span>{shortDay(p.date)}</span><span className="tabular-nums">{p.value} {s.unit}</span></li>
              ))}
            </ul>
          </details>
        </section>
      ))}
    </div>
  )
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
