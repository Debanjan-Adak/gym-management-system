import { useMyTrainer } from './api'

export default function TrainerPage() {
  const { data, isPending, isError, refetch } = useMyTrainer()
  return (
    <>
      <h1 className="mb-4 text-4xl font-black">My trainer</h1>
      {isPending ? (
        <div className="h-36 animate-pulse rounded-[var(--radius-lg)] bg-card" aria-busy="true" />
      ) : isError ? (
        <div role="alert" className="rounded-[var(--radius-lg)] border p-5">
          <p className="font-semibold">Couldn't load your trainer.</p>
          <button onClick={() => refetch()} className="mt-3 rounded-full border px-5 text-sm">Try again</button>
        </div>
      ) : !data ? (
        <div className="rounded-[var(--radius-lg)] border border-dashed p-6">
          <p className="font-semibold">No trainer assigned yet.</p>
          <p className="mt-1 text-sm text-muted-foreground">Ask at the front desk to be matched with a trainer.</p>
        </div>
      ) : (
        <section className="rounded-[var(--radius-lg)] border bg-card p-5">
          <h2 className="text-2xl font-extrabold">{data.display_name ?? 'Your trainer'}</h2>
          {data.experience_years != null && <p className="text-sm text-muted-foreground">{data.experience_years} yrs experience</p>}
          {data.bio && <p className="mt-3 text-sm">{data.bio}</p>}
          {data.specializations.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2">
              {data.specializations.map((s) => (
                <li key={s} className="rounded-full bg-secondary px-3 py-1 text-xs">{s}</li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  )
}
