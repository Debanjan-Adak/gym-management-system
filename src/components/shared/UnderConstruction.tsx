import { Barricade } from '@phosphor-icons/react'

/** A sticker for features that are not built yet (all AI features for now). Yellow with hazard stripes,
 *  so it reads as "coming later", not as broken or empty. Colors come from the tokens only. */
export function UnderConstruction({ label = 'Under construction' }: { label?: string }) {
  return (
    <span className="inline-flex -rotate-2 items-stretch overflow-hidden rounded-[var(--radius-sm)] bg-[var(--occ-mid-bg)] text-[var(--occ-fg)] shadow-[0_2px_0_var(--occ-fg)]">
      <span
        aria-hidden="true"
        className="w-3 shrink-0"
        style={{ background: 'repeating-linear-gradient(135deg, var(--occ-fg) 0 4px, transparent 4px 8px)' }}
      />
      <span className="flex items-center gap-1.5 px-2.5 py-1 text-sm font-bold">
        <Barricade size={16} weight="bold" aria-hidden="true" />
        {label}
      </span>
    </span>
  )
}
