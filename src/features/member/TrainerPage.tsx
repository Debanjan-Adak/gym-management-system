import { useMyTrainer } from './api'
import { SkeletonCard } from '@/components/shared/Skeleton'
import { btn, tagOutline } from '@/components/shared/styles'

export default function TrainerPage() {
  const { data, isPending, isError, refetch } = useMyTrainer()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">My trainer</h1>
      {isPending ? (
        <SkeletonCard className="h-36 rounded-[var(--radius-lg)]" />
      ) : isError ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border p-4">
          <p className="font-semibold">Couldn't load your trainer</p>
          <button onClick={() => refetch()} className={btn('secondary', 'sm', 'mt-3')}>Try again</button>
        </div>
      ) : !data ? (
        <div className="rounded-[var(--radius-lg)] border border-dashed p-6">
          <p className="font-semibold">No trainer assigned yet.</p>
        </div>
      ) : (
        <section className="rounded-[var(--radius-lg)] border bg-card p-4">
          <h2 className="text-2xl font-bold">{data.display_name ?? 'Your trainer'}</h2>
          {data.experience_years != null && <p className="text-sm text-muted-foreground">{data.experience_years} yrs experience</p>}
          {data.bio && <p className="mt-3 text-sm">{data.bio}</p>}
          {data.specializations.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {data.specializations.map((s) => (
                <li key={s} className={tagOutline}>{s}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  )
}
