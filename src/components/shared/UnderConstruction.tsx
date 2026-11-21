/** A quiet status tag for features that are not built yet (all AI features for now).
 *  Muted pill, dot-matrix text and a row of unlit dots. Colors come from the tokens only. */
export function UnderConstruction({ label = 'Coming soon' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] px-2.5 py-1 text-xs font-medium leading-none text-[var(--text-faint)]">
      <span aria-hidden="true" className="flex gap-0.5">
        <span className="size-1 rounded-full bg-[var(--text-faint)] opacity-60" />
        <span className="size-1 rounded-full bg-[var(--text-faint)] opacity-35" />
        <span className="size-1 rounded-full bg-[var(--text-faint)] opacity-15" />
      </span>
      {label}
    </span>
  )
}
