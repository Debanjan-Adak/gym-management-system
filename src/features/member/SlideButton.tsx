import { ArrowRight } from '@phosphor-icons/react'

/** The bottom of a slide: what a tap opens, with room beside it for the page dots. The slide itself is the link.
 *  Black, not orange: the owner prefers it on the coloured cards. */
export function SlideButton({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="kit-slide-button inline-flex h-11 w-fit items-center gap-2 rounded-full bg-[var(--occ-fg)] px-4 text-base font-bold text-white">
      {children}<ArrowRight size={20} weight="bold" />
    </span>
  )
}
