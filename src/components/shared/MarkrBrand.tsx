import type { ReactNode } from 'react'
/** "markr" in the same dot font and style as the figures (.dot-num), in the markr colour, then the period as one solid circle
 *  (the dot font would draw it as a cluster of dots). Size it with a text-* class. */
export function MarkrWord({ className = '' }: { className?: string }) {
  return (
    <span className={`dot-num markr-word !my-0 text-[var(--markr)] ${className}`}>
      markr<span aria-hidden className="ml-[0.06em] inline-block size-[0.17em] rounded-full bg-current" /><span className="sr-only">.</span>
    </span>
  )
}

/** The markr. wordmark at the top right of every signed-in screen on a PC; a phone gives that space to the page. `className` sets the width so it lines up
 *  with the page column of each layout. `children` are PC controls that follow the wordmark (bell, profile); the gym
 *  logo then moves before it so those stay together. */
export function MarkrBrand({ className = '', gymLogo, gymName, children }: { className?: string; gymLogo?: string | null; gymName?: string; children?: ReactNode }) {
  // The gym's own logo, on a PC only; nothing when none is uploaded (the markr. mark is not the gym's logo).
  const logo = gymLogo && <img src={gymLogo} alt={gymName ?? ''} className="hidden size-12 object-contain lg:block" />
  return (
    <div className={`mx-auto hidden items-center justify-end gap-4 lg:flex lg:px-12 lg:pt-4 ${className}`}>
      {children ? logo : null}
      <MarkrWord className="text-2xl" />
      {children || logo}
    </div>
  )
}
