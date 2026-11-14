import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase/client'

// Design-direction preview only. Gym name is live; every other value is a labelled sample.
export default function Preview() {
  const { data } = useQuery({
    queryKey: ['gym-public-profile'],
    queryFn: async () => {
      const { data, error } = await supabase.from('gym_public_profile').select('gym_name, city').maybeSingle()
      if (error) throw error
      return data
    },
  })

  return (
    <main className="mx-auto max-w-md px-4 pb-24 pt-4">
      <header className="flex items-center justify-between rounded-[var(--radius-pill)] border px-5 py-2">
        <span className="font-heading text-xl font-extrabold leading-none">{data?.gym_name ?? 'Gym'}</span>
        <span className="rounded-full border px-3 py-1 text-xs text-muted-foreground">Sample</span>
      </header>

      <p className="mt-6 text-sm text-[var(--text-faint)]">Direction preview · values below are samples, not live data</p>

      <div className="mt-3 grid grid-cols-2 gap-[var(--tile-gap)]">
        <section className="col-span-2 rounded-[var(--radius-lg)] bg-tile-paper p-5 text-tile-paper-fg">
          <p className="text-sm opacity-70">Membership</p>
          <h1 className="mt-1 text-4xl font-black leading-none">24 days left</h1>
          <p className="mt-3 text-sm opacity-80">Active · ends 8 Dec</p>
        </section>

        <section className="rounded-[var(--radius-lg)] border bg-card p-4">
          <p className="text-sm text-muted-foreground">In the gym now</p>
          <p className="mt-2 font-heading text-6xl font-black leading-none">42</p>
          <p className="mt-2 text-xs text-[var(--occ-mid)]">Moderate · of 120</p>
        </section>

        <section className="flex flex-col justify-between rounded-[var(--radius-lg)] bg-accent p-4 text-accent-foreground">
          <p className="text-sm font-medium">Coming today?</p>
          <button className="mt-6 rounded-full bg-black px-4 text-sm font-semibold text-white">Vote 6 pm</button>
        </section>

        <section className="col-span-2 rounded-[var(--radius-lg)] border bg-card p-4">
          <h2 className="text-lg font-bold">Your trainer</h2>
          <p className="mt-1 text-sm text-muted-foreground">Not assigned yet. Ask reception.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-secondary px-3 py-1 text-xs">Strength</span>
            <span className="rounded-full bg-secondary px-3 py-1 text-xs">Mobility</span>
          </div>
        </section>

        <section className="col-span-2 rounded-[var(--radius-lg)] bg-tile-sand p-4 text-tile-sand-fg">
          <p className="text-sm font-semibold">Renew or freeze?</p>
          <p className="mt-1 text-sm">Ask at the front desk.</p>
        </section>
      </div>

      <nav className="fixed inset-x-0 bottom-0 mx-auto flex max-w-md justify-around border-t bg-background px-2 pb-[env(safe-area-inset-bottom)] pt-1 text-xs">
        {['Home', 'Plan', 'Busy', 'Train', 'More'].map((t, i) => (
          <span key={t} className={`flex min-h-12 min-w-12 items-center justify-center rounded-full px-3 ${i === 0 ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{t}</span>
        ))}
      </nav>
    </main>
  )
}
