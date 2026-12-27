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

/** The markr. wordmark at the top right of every signed-in screen on a PC, on the same line as the page title; a phone gives that space to the page. `children` are PC controls that follow the wordmark (bell, profile).
 *  The gym's own logo is in the side rail. */
export function MarkrBrand({ className = '', children }: { className?: string; children?: ReactNode }) {
  return (
    <div className={`absolute right-8 top-4 z-10 hidden min-h-12 items-center justify-end gap-4 lg:flex ${className}`}>
      <MarkrWord className="text-2xl" />
      {children}
    </div>
  )
}
