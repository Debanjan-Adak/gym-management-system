import { Sparkle } from '@phosphor-icons/react'
import { openMarkr } from './MarkrChat'

/** Overview tile that opens the markr. Intelligence chat. */
export function MarkrTile() {
  return (
    <button
      type="button"
      onClick={openMarkr}
      className="tile col-span-2 flex min-h-24 items-center gap-4 rounded-[var(--radius-lg)] border bg-card p-4 text-left lg:col-span-4 lg:p-5"
    >
      <Sparkle size={28} weight="fill" className="shrink-0 text-accent" aria-hidden="true" />
      <span className="text-base font-extrabold">Analyze with markr. Intelligence</span>
    </button>
  )
}
