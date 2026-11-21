import { useTrainerResults } from './api'

const fmt = (n: number, unit: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} ${unit}`
const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null).map(Number)
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null
}

/** Clients this trainer has tracked for at least 4 weeks, with average and per-client changes. Facts only, no rating. */
export function TrainerResults({ publicId }: { publicId: string }) {
  const { data } = useTrainerResults(publicId)
  if (!data || data.length === 0) return null
  const w = avg(data.map((r) => r.weight_change))
  const waist = avg(data.map((r) => r.waist_change))
  return (
    <div className="mt-4 rounded-[var(--radius-md)] bg-secondary p-4">
      <p className="text-sm font-bold">Client results</p>
      <p className="mt-1 text-sm text-muted-foreground">
        {data.length} {data.length === 1 ? 'client' : 'clients'} tracked for 4+ weeks
        {w != null && ` · weight ${fmt(w, 'kg')} on average`}
        {waist != null && ` · waist ${fmt(waist, 'cm')} on average`}
      </p>
      <ul className="mt-2 divide-y divide-dashed divide-border text-sm">
        {data.map((r, i) => (
          <li key={i} className="flex flex-wrap justify-between gap-x-3 py-1.5">
            <span className="font-semibold">{r.label} <span className="font-normal text-muted-foreground">· {r.weeks} wk</span></span>
            <span className="tabular-nums">
              {[
                r.weight_change != null && `${fmt(Number(r.weight_change), 'kg')}`,
                r.waist_change != null && `waist ${fmt(Number(r.waist_change), 'cm')}`,
                r.chest_change != null && `chest ${fmt(Number(r.chest_change), 'cm')}`,
                r.bicep_change != null && `bicep ${fmt(Number(r.bicep_change), 'cm')}`,
              ].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
