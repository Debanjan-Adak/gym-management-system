/** "markr" in the same dot font and style as the figures (.dot-num), in the markr colour, then the period as one solid circle
 *  (the dot font would draw it as a cluster of dots). Size it with a text-* class. */
export function MarkrWord({ className = '' }: { className?: string }) {
  return (
    <span className={`dot-num !my-0 text-[var(--markr)] ${className}`}>
      markr<span aria-hidden className="ml-[0.06em] inline-block size-[0.17em] rounded-full bg-current" /><span className="sr-only">.</span>
    </span>
  )
}

/** The markr. wordmark at the top right of every signed-in screen. `className` sets the width so it lines up
 *  with the page column of each layout. */
export function MarkrBrand({ className = '', gymLogo, gymName }: { className?: string; gymLogo?: string | null; gymName?: string }) {
  return (
    <div className={`mx-auto flex items-center justify-end gap-4 px-4 pt-3 lg:px-12 lg:pt-4 ${className}`}>
      <MarkrWord className="text-2xl" />
      {/* The gym's own logo, top right on a PC; nothing when none is uploaded (the markr. mark is not the gym's logo). */}
      {gymLogo && <img src={gymLogo} alt={gymName ?? ''} className="hidden size-12 object-contain lg:block" />}
    </div>
  )
}
