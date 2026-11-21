import { useSetShareTransformation, useShareTransformation } from './progress-api'

/** The member's choice to show their name next to their progress on the public trainers page. */
export function ShareToggle() {
  const query = useShareTransformation()
  const set = useSetShareTransformation()
  const on = query.data ?? false
  return (
    <div className="mt-8 rounded-[var(--radius-lg)] border bg-card p-5">
      <label className="flex min-h-12 items-center justify-between gap-4">
        <span className="text-sm">
          <span className="block font-semibold">Show my progress to new members choosing a trainer</span>
          <span className="mt-1 block text-muted-foreground">If off, your name is hidden.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-checked={on}
          checked={on}
          disabled={query.isPending || set.isPending}
          onChange={(e) => set.mutate(e.target.checked)}
          className="size-6 shrink-0 accent-[var(--accent)]"
        />
      </label>
      {set.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn't save. Try again.</p>}
    </div>
  )
}
