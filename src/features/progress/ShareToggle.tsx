import { useSetShareTransformation, useShareTransformation } from './progress-api'

/** The member's choice to show their name next to their progress on the public trainers page. */
export function ShareToggle() {
  const query = useShareTransformation()
  const set = useSetShareTransformation()
  const on = query.data ?? false
  return (
    <div className="rounded-[var(--radius-lg)] border bg-card p-4">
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
          className="relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-[var(--border-strong)] transition-colors duration-[var(--dur-fast)] checked:bg-accent disabled:opacity-50 before:absolute before:left-1 before:top-1 before:size-5 before:rounded-full before:bg-foreground before:transition-transform before:duration-[var(--dur-fast)] checked:before:translate-x-5 motion-reduce:before:transition-none"
        />
      </label>
      {set.isError && <p role="alert" className="mt-2 text-sm text-[var(--danger)]">Couldn't save. Try again.</p>}
    </div>
  )
}
