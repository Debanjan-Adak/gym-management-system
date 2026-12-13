/** "markr." in the same dot font and style as the figures (.dot-num), in the markr colour. Size it with a text-* class. */
export function MarkrWord({ className = '' }: { className?: string }) {
  return (
    <span className={`dot-num !my-0 text-[var(--markr)] ${className}`}>
      markr.
    </span>
  )
}

/** The markr. wordmark at the top right of every signed-in screen. `className` sets the width so it lines up
 *  with the page column of each layout. */
export function MarkrBrand({ className = '' }: { className?: string }) {
  return (
    <div className={`mx-auto flex justify-end px-4 pt-3 lg:px-12 lg:pt-5 ${className}`}>
      <MarkrWord className="text-2xl" />
    </div>
  )
}
