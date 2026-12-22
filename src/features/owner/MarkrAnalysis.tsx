import { Sparkle } from '@phosphor-icons/react'
import { openMarkr } from './MarkrChat'

/** Overview tile that opens the markr. Intelligence chat. */
export function MarkrTile() {
  return (
    <button
      type="button"
      onClick={openMarkr}
      className="kit-tone-ink kit-card kit-openable flex min-h-20 w-full items-center gap-4 rounded-[var(--radius-lg)] p-4 text-left"
    >
      <Sparkle size={28} weight="fill" className="kit-icon shrink-0 text-accent" aria-hidden="true" />
      <span className="text-base font-extrabold">Ask markr. about your gym</span>
    </button>
  )
}
